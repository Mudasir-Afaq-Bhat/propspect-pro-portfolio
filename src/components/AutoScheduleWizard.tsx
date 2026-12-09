import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import { 
  Calendar, 
  MapPin, 
  Users, 
  Settings, 
  Wand2, 
  ChevronLeft, 
  ChevronRight,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Car,
  Train,
  Bike,
  Footprints
} from 'lucide-react';
import { format, addDays } from 'date-fns';
import { ScheduleRoutePreview } from '@/components/ScheduleRoutePreview';

interface Report {
  id: string;
  type: string;
  status: string;
  workflow_state: string | null;
  scheduled_at: string | null;
  property_id: string;
  property: {
    address_line1: string;
    city: string;
    latitude: number | null;
    longitude: number | null;
    estimated_service_minutes: number | null;
    time_window_start: string | null;
    time_window_end: string | null;
  } | null;
}

interface Clerk {
  id: string;
  name: string;
  hasSettings: boolean;
}

interface ScheduleResult {
  scheduled: Array<{
    report_id: string;
    property_id: string;
    clerk_id: string;
    start_time: string;
    end_time: string;
    sequence_index: number;
    drive_minutes_from_previous: number;
  }>;
  unassigned: Array<{
    report_id: string;
    reason: string;
  }>;
  summary: {
    total_scheduled: number;
    total_unassigned: number;
    total_drive_minutes: number;
    total_service_minutes: number;
    route_source?: 'google' | 'haversine' | 'mixed' | 'none';
  };
}

interface AutoScheduleWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgId: string;
  onScheduleCreated: () => void;
}

const STEPS = [
  { id: 1, title: 'Date Range', icon: Calendar },
  { id: 2, title: 'Inspections', icon: MapPin },
  { id: 3, title: 'Clerks', icon: Users },
  { id: 4, title: 'Constraints', icon: Settings },
  { id: 5, title: 'Generate', icon: Wand2 },
];

const REPORT_TYPE_LABELS: Record<string, string> = {
  check_in: 'Check-In',
  check_out: 'Check-Out',
  interim: 'Mid-Term',
  snagging: 'Snagging',
};

export const AutoScheduleWizard = ({ 
  open, 
  onOpenChange, 
  orgId, 
  onScheduleCreated 
}: AutoScheduleWizardProps) => {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [reports, setReports] = useState<Report[]>([]);
  const [clerks, setClerks] = useState<Clerk[]>([]);
  const [result, setResult] = useState<ScheduleResult | null>(null);

  // Step 1: Date Range
  // Start date should be today or later
  const today = format(new Date(), 'yyyy-MM-dd');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(format(addDays(new Date(), 7), 'yyyy-MM-dd'));
  const [excludeWeekends, setExcludeWeekends] = useState(true);

  // Step 2: Report/Inspection filters
  const [selectedReportIds, setSelectedReportIds] = useState<string[]>([]);
  const [reportFilter, setReportFilter] = useState({
    city: '',
    reportType: '' as string,
    hasCoordinates: true,
  });

  // Step 3: Clerk selection
  const [selectedClerkIds, setSelectedClerkIds] = useState<string[]>([]);

  // Step 4: Constraints
  const [constraints, setConstraints] = useState({
    defaultServiceMinutes: 60,
    maxVisitsPerDay: 8,
    maxDriveMinutesPerDay: 480,
    respectTimeWindows: true,
    optimizationGoal: 'minimize_travel' as 'minimize_travel' | 'balance_workload' | 'earliest_due',
    transportMode: 'DRIVE' as 'DRIVE' | 'TRANSIT' | 'WALK' | 'BICYCLE',
    // Break options
    includeLunchBreak: false,
    lunchBreakMinutes: 60,
    lunchBreakStart: '12:00',
    breakAfterEachVisit: 0, // minutes
  });

  useEffect(() => {
    if (open && orgId) {
      loadData();
    }
  }, [open, orgId]);

  useEffect(() => {
    // Auto-select all filtered reports
    const filteredReps = getFilteredReports();
    setSelectedReportIds(filteredReps.map(r => r.id));
  }, [reports, reportFilter]);

  const loadData = async () => {
    setLoading(true);
    try {
      // Load unscheduled reports (pending workflow_state and no scheduled_at, OR draft status)
      // Exclude reports that already have schedule_events linked
      const { data: scheduledReportIds } = await supabase
        .from('schedule_events')
        .select('report_id')
        .not('report_id', 'is', null);
      
      const alreadyScheduledIds = new Set((scheduledReportIds || []).map((e: any) => e.report_id));

      const { data: reportsData } = await supabase
        .from('reports')
        .select(`
          id, 
          type, 
          status, 
          workflow_state,
          scheduled_at,
          property_id,
          property:properties(
            address_line1, 
            city, 
            latitude, 
            longitude, 
            estimated_service_minutes, 
            time_window_start, 
            time_window_end
          )
        `)
        .eq('org_id', orgId)
        .is('deleted_at', null)
        .in('workflow_state', ['pending', 'assigned']) // Only pending or assigned inspections
        .order('created_at', { ascending: false });

      // Filter out reports that are already in schedule_events
      const unscheduledReports = (reportsData || [])
        .filter((r: any) => !alreadyScheduledIds.has(r.id))
        .map((r: any) => ({
          ...r,
          property: Array.isArray(r.property) ? r.property[0] : r.property
        }));

      setReports(unscheduledReports);

      // Load clerks with their settings
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, name')
        .eq('org_id', orgId)
        .order('name');

      if (profilesData) {
        const { data: settingsData } = await supabase
          .from('clerk_settings')
          .select('user_id');

        const settingsUserIds = new Set((settingsData || []).map((s: any) => s.user_id));
        
        const clerksWithSettings = profilesData.map(p => ({
          id: p.id,
          name: p.name,
          hasSettings: settingsUserIds.has(p.id)
        }));
        
        setClerks(clerksWithSettings);
        setSelectedClerkIds(clerksWithSettings.map(c => c.id));
      }
    } catch (error) {
      console.error('Error loading data:', error);
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const getFilteredReports = () => {
    return reports.filter(r => {
      if (!r.property) return false;
      if (reportFilter.hasCoordinates && (!r.property.latitude || !r.property.longitude)) return false;
      if (reportFilter.city && !r.property.city.toLowerCase().includes(reportFilter.city.toLowerCase())) return false;
      if (reportFilter.reportType && r.type !== reportFilter.reportType) return false;
      return true;
    });
  };

  const handleGenerate = async () => {
    if (selectedReportIds.length === 0) {
      toast.error('Please select at least one inspection');
      return;
    }
    if (selectedClerkIds.length === 0) {
      toast.error('Please select at least one clerk');
      return;
    }

    setGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke('optimize-schedule', {
        body: {
          org_id: orgId,
          start_date: startDate,
          end_date: endDate,
          exclude_weekends: excludeWeekends,
          report_ids: selectedReportIds,
          clerk_ids: selectedClerkIds,
          transport_mode: constraints.transportMode,
          constraints: {
            default_service_minutes: constraints.defaultServiceMinutes,
            max_visits_per_day: constraints.maxVisitsPerDay,
            max_drive_minutes_per_day: constraints.maxDriveMinutesPerDay,
            respect_time_windows: constraints.respectTimeWindows,
            optimization_goal: constraints.optimizationGoal,
            include_lunch_break: constraints.includeLunchBreak,
            lunch_break_minutes: constraints.lunchBreakMinutes,
            lunch_break_start: constraints.lunchBreakStart,
            break_after_each_visit: constraints.breakAfterEachVisit,
          }
        }
      });

      if (error) throw error;

      setResult(data);
      toast.success(`Generated schedule: ${data.summary.total_scheduled} inspections scheduled`);
    } catch (error: any) {
      console.error('Error generating schedule:', error);
      toast.error(error.message || 'Failed to generate schedule');
    } finally {
      setGenerating(false);
    }
  };

  const handleApplySchedule = async () => {
    if (!result) return;

    try {
      const { error } = await supabase.functions.invoke('apply-schedule', {
        body: { action: 'apply_all', org_id: orgId }
      });

      if (error) throw error;

      toast.success('Schedule applied successfully');
      onScheduleCreated();
      onOpenChange(false);
    } catch (error: any) {
      console.error('Error applying schedule:', error);
      toast.error(error.message || 'Failed to apply schedule');
    }
  };

  const handleDiscardSchedule = async () => {
    try {
      const { error } = await supabase.functions.invoke('discard-schedule', {
        body: { org_id: orgId }
      });

      if (error) throw error;

      setResult(null);
      toast.success('Draft schedule discarded');
    } catch (error: any) {
      console.error('Error discarding schedule:', error);
      toast.error(error.message || 'Failed to discard schedule');
    }
  };

  const filteredReports = getFilteredReports();
  const uniqueCities = [...new Set(reports.map(r => r.property?.city).filter(Boolean))].sort();
  const uniqueReportTypes = [...new Set(reports.map(r => r.type))];

  // Prepare stops data for route preview map
  const scheduledStopsForPreview = useMemo(() => {
    if (!result) return [];
    return result.scheduled.map(item => {
      const report = reports.find(r => r.id === item.report_id);
      const clerk = clerks.find(c => c.id === item.clerk_id);
      return {
        property_id: item.property_id,
        property_address: report?.property?.address_line1 || 'Unknown',
        property_city: report?.property?.city || '',
        latitude: report?.property?.latitude || 0,
        longitude: report?.property?.longitude || 0,
        clerk_id: item.clerk_id,
        clerk_name: clerk?.name || 'Unknown',
        start_time: item.start_time,
        sequence_index: item.sequence_index,
        drive_minutes_from_previous: item.drive_minutes_from_previous,
      };
    }).filter(s => s.latitude !== 0 && s.longitude !== 0);
  }, [result, reports, clerks]);

  const renderStep = () => {
    switch (step) {
      case 1:
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Start Date</Label>
                <Input
                  type="date"
                  value={startDate}
                  min={today}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>End Date</Label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox
                id="excludeWeekends"
                checked={excludeWeekends}
                onCheckedChange={(checked) => setExcludeWeekends(checked as boolean)}
              />
              <Label htmlFor="excludeWeekends">Exclude weekends</Label>
            </div>
          </div>
        );

      case 2:
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Filter by City</Label>
                <Select
                  value={reportFilter.city || "all"}
                  onValueChange={(value) => setReportFilter({ ...reportFilter, city: value === "all" ? "" : value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All cities" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All cities</SelectItem>
                    {uniqueCities.map((city) => (
                      <SelectItem key={city} value={city as string}>{city as string}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Filter by Type</Label>
                <Select
                  value={reportFilter.reportType || "all"}
                  onValueChange={(value) => setReportFilter({ ...reportFilter, reportType: value === "all" ? "" : value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All types</SelectItem>
                    {uniqueReportTypes.map((type) => (
                      <SelectItem key={type} value={type}>{REPORT_TYPE_LABELS[type] || type}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 flex flex-col justify-end">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="hasCoordinates"
                    checked={reportFilter.hasCoordinates}
                    onCheckedChange={(checked) => setReportFilter({ ...reportFilter, hasCoordinates: checked as boolean })}
                  />
                  <Label htmlFor="hasCoordinates">Has coordinates only</Label>
                </div>
              </div>
            </div>
            
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                {selectedReportIds.length} of {filteredReports.length} inspections selected
              </span>
              <div className="space-x-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedReportIds(filteredReports.map(r => r.id))}
                >
                  Select All
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedReportIds([])}
                >
                  Clear
                </Button>
              </div>
            </div>

            <ScrollArea className="h-[300px] border rounded-md p-2">
              <div className="space-y-2">
                {filteredReports.map((report) => (
                  <div key={report.id} className="flex items-center space-x-2 p-2 hover:bg-muted rounded">
                    <Checkbox
                      checked={selectedReportIds.includes(report.id)}
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setSelectedReportIds([...selectedReportIds, report.id]);
                        } else {
                          setSelectedReportIds(selectedReportIds.filter(id => id !== report.id));
                        }
                      }}
                    />
                    <Badge variant="secondary" className="text-xs shrink-0">
                      {REPORT_TYPE_LABELS[report.type] || report.type}
                    </Badge>
                    <div className="flex-1">
                      <div className="font-medium text-sm">{report.property?.address_line1}</div>
                      <div className="text-xs text-muted-foreground">{report.property?.city}</div>
                    </div>
                    {report.property?.latitude && report.property?.longitude && (
                      <Badge variant="outline" className="text-xs">
                        <MapPin className="h-3 w-3 mr-1" />
                        GPS
                      </Badge>
                    )}
                  </div>
                ))}
                {filteredReports.length === 0 && (
                  <div className="text-center text-muted-foreground py-8">
                    No unscheduled inspections found. Create reports first, then schedule them here.
                  </div>
                )}
              </div>
            </ScrollArea>
          </div>
        );

      case 3:
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                {selectedClerkIds.length} of {clerks.length} clerks selected
              </span>
              <div className="space-x-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedClerkIds(clerks.map(c => c.id))}
                >
                  Select All
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedClerkIds([])}
                >
                  Clear
                </Button>
              </div>
            </div>

            <ScrollArea className="h-[300px] border rounded-md p-2">
              <div className="space-y-2">
                {clerks.map((clerk) => (
                  <div key={clerk.id} className="flex items-center space-x-2 p-2 hover:bg-muted rounded">
                    <Checkbox
                      checked={selectedClerkIds.includes(clerk.id)}
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setSelectedClerkIds([...selectedClerkIds, clerk.id]);
                        } else {
                          setSelectedClerkIds(selectedClerkIds.filter(id => id !== clerk.id));
                        }
                      }}
                    />
                    <div className="flex-1">
                      <div className="font-medium text-sm">{clerk.name}</div>
                    </div>
                    {clerk.hasSettings ? (
                      <Badge variant="secondary" className="text-xs">
                        <CheckCircle2 className="h-3 w-3 mr-1" />
                        Configured
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-xs text-muted-foreground">
                        <AlertCircle className="h-3 w-3 mr-1" />
                        Using defaults
                      </Badge>
                    )}
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        );

      case 4:
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Default Service Time (minutes)</Label>
                <Input
                  type="number"
                  value={constraints.defaultServiceMinutes}
                  onChange={(e) => setConstraints({ ...constraints, defaultServiceMinutes: parseInt(e.target.value) || 60 })}
                />
              </div>
              <div className="space-y-2">
                <Label>Max Visits Per Day</Label>
                <Input
                  type="number"
                  value={constraints.maxVisitsPerDay}
                  onChange={(e) => setConstraints({ ...constraints, maxVisitsPerDay: parseInt(e.target.value) || 8 })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Max Driving Time Per Day (minutes)</Label>
              <Input
                type="number"
                value={constraints.maxDriveMinutesPerDay}
                onChange={(e) => setConstraints({ ...constraints, maxDriveMinutesPerDay: parseInt(e.target.value) || 480 })}
              />
            </div>

            <div className="flex items-center space-x-2">
              <Checkbox
                id="respectTimeWindows"
                checked={constraints.respectTimeWindows}
                onCheckedChange={(checked) => setConstraints({ ...constraints, respectTimeWindows: checked as boolean })}
              />
              <Label htmlFor="respectTimeWindows">Respect property time windows</Label>
            </div>

            {/* Break Options */}
            <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
              <Label className="text-base font-semibold">Break Options</Label>
              
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="includeLunchBreak"
                  checked={constraints.includeLunchBreak}
                  onCheckedChange={(checked) => setConstraints({ ...constraints, includeLunchBreak: checked as boolean })}
                />
                <Label htmlFor="includeLunchBreak">Include lunch break</Label>
              </div>
              
              {constraints.includeLunchBreak && (
                <div className="grid grid-cols-2 gap-4 ml-6">
                  <div className="space-y-2">
                    <Label>Lunch start time</Label>
                    <Input
                      type="time"
                      value={constraints.lunchBreakStart}
                      onChange={(e) => setConstraints({ ...constraints, lunchBreakStart: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Duration (minutes)</Label>
                    <Input
                      type="number"
                      value={constraints.lunchBreakMinutes}
                      onChange={(e) => setConstraints({ ...constraints, lunchBreakMinutes: parseInt(e.target.value) || 60 })}
                    />
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <Label>Break after each inspection (minutes)</Label>
                <Input
                  type="number"
                  min={0}
                  max={30}
                  value={constraints.breakAfterEachVisit}
                  onChange={(e) => setConstraints({ ...constraints, breakAfterEachVisit: parseInt(e.target.value) || 0 })}
                  placeholder="0"
                />
                <p className="text-xs text-muted-foreground">Add a short break between inspections (0-30 minutes)</p>
              </div>
            </div>

            <div className="space-y-3">
              <Label>Optimization Goal</Label>
              <RadioGroup
                value={constraints.optimizationGoal}
                onValueChange={(value: any) => setConstraints({ ...constraints, optimizationGoal: value })}
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="minimize_travel" id="minimize_travel" />
                  <Label htmlFor="minimize_travel">Minimize total driving time</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="balance_workload" id="balance_workload" />
                  <Label htmlFor="balance_workload">Balance workload across clerks</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="earliest_due" id="earliest_due" />
                  <Label htmlFor="earliest_due">Prioritize earliest due dates</Label>
                </div>
              </RadioGroup>
            </div>

            <div className="space-y-3">
              <Label>Default Transport Mode</Label>
              <p className="text-xs text-muted-foreground">
                Each clerk's personal preference (set in their profile) will override this when available.
              </p>
              <RadioGroup
                value={constraints.transportMode}
                onValueChange={(value: any) => setConstraints({ ...constraints, transportMode: value })}
                className="grid grid-cols-2 gap-2"
              >
                <div className="flex items-center space-x-2 p-3 border rounded-md hover:bg-muted cursor-pointer">
                  <RadioGroupItem value="DRIVE" id="transport_drive" />
                  <Car className="h-4 w-4" />
                  <Label htmlFor="transport_drive" className="cursor-pointer">Driving</Label>
                </div>
                <div className="flex items-center space-x-2 p-3 border rounded-md hover:bg-muted cursor-pointer">
                  <RadioGroupItem value="TRANSIT" id="transport_transit" />
                  <Train className="h-4 w-4" />
                  <Label htmlFor="transport_transit" className="cursor-pointer">Public Transit</Label>
                </div>
                <div className="flex items-center space-x-2 p-3 border rounded-md hover:bg-muted cursor-pointer">
                  <RadioGroupItem value="BICYCLE" id="transport_bicycle" />
                  <Bike className="h-4 w-4" />
                  <Label htmlFor="transport_bicycle" className="cursor-pointer">Cycling</Label>
                </div>
                <div className="flex items-center space-x-2 p-3 border rounded-md hover:bg-muted cursor-pointer">
                  <RadioGroupItem value="WALK" id="transport_walk" />
                  <Footprints className="h-4 w-4" />
                  <Label htmlFor="transport_walk" className="cursor-pointer">Walking</Label>
                </div>
              </RadioGroup>
            </div>
          </div>
        );

      case 5:
        return (
          <div className="space-y-6">
            {!result ? (
              <Card>
                <CardHeader>
                  <CardTitle>Ready to Generate</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-muted-foreground">Date Range:</span>
                      <div className="font-medium">{startDate} to {endDate}</div>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Inspections:</span>
                      <div className="font-medium">{selectedReportIds.length} selected</div>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Clerks:</span>
                      <div className="font-medium">{selectedClerkIds.length} selected</div>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Optimization:</span>
                      <div className="font-medium capitalize">{constraints.optimizationGoal.replace('_', ' ')}</div>
                    </div>
                  </div>

                  <Button 
                    onClick={handleGenerate} 
                    className="w-full"
                    disabled={generating}
                  >
                    {generating ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Generating Schedule...
                      </>
                    ) : (
                      <>
                        <Wand2 className="h-4 w-4 mr-2" />
                        Generate Draft Schedule
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <CheckCircle2 className="h-5 w-5 text-green-500" />
                      Schedule Generated
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-muted-foreground">Inspections Scheduled:</span>
                        <div className="font-medium text-lg text-green-600">{result.summary.total_scheduled}</div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Unassigned:</span>
                        <div className="font-medium text-lg text-orange-600">{result.summary.total_unassigned}</div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Total Drive Time:</span>
                        <div className="font-medium">{Math.round(result.summary.total_drive_minutes / 60)}h {result.summary.total_drive_minutes % 60}m</div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Total Service Time:</span>
                        <div className="font-medium">{Math.round(result.summary.total_service_minutes / 60)}h {result.summary.total_service_minutes % 60}m</div>
                      </div>
                      <div className="col-span-2 pt-2 border-t">
                        <span className="text-muted-foreground">Travel Time Provider:</span>
                        <div className="font-medium flex items-center gap-2 mt-1">
                          {result.summary.route_source === 'google' ? (
                            <>
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                                Google Routes API
                              </span>
                              <span className="text-xs text-muted-foreground">Real-time traffic data</span>
                            </>
                          ) : result.summary.route_source === 'haversine' ? (
                            <>
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200">
                                Estimated (Haversine)
                              </span>
                              <span className="text-xs text-muted-foreground">Straight-line estimates with urban speed factors</span>
                            </>
                          ) : result.summary.route_source === 'mixed' ? (
                            <>
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                                Mixed
                              </span>
                              <span className="text-xs text-muted-foreground">Some routes from Google, some estimated</span>
                            </>
                          ) : (
                            <span className="text-muted-foreground text-xs">No travel time calculation needed</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Route Preview Map */}
                {scheduledStopsForPreview.length > 0 && (
                  <ScheduleRoutePreview 
                    scheduledStops={scheduledStopsForPreview}
                    clerks={clerks}
                  />
                )}

                {result.unassigned.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm flex items-center gap-2">
                        <AlertCircle className="h-4 w-4 text-orange-500" />
                        Unassigned Inspections ({result.unassigned.length})
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ScrollArea className="h-[150px]">
                        <div className="space-y-2 text-sm">
                          {result.unassigned.map((item, i) => {
                            const report = reports.find(r => r.id === item.report_id);
                            return (
                              <div key={i} className="flex justify-between items-center">
                                <span>{report?.property?.address_line1 || item.report_id}</span>
                                <Badge variant="outline" className="text-xs">{item.reason}</Badge>
                              </div>
                            );
                          })}
                        </div>
                      </ScrollArea>
                    </CardContent>
                  </Card>
                )}

                <div className="flex gap-2">
                  <Button variant="outline" onClick={handleDiscardSchedule} className="flex-1">
                    Discard Draft
                  </Button>
                  <Button onClick={handleApplySchedule} className="flex-1">
                    Apply Schedule
                  </Button>
                </div>
              </div>
            )}
          </div>
        );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wand2 className="h-5 w-5" />
            Auto-Schedule Wizard
          </DialogTitle>
          <DialogDescription>
            Automatically schedule inspections to minimize travel time
          </DialogDescription>
        </DialogHeader>

        {/* Progress Steps */}
        <div className="flex items-center justify-between px-2 py-4">
          {STEPS.map((s, index) => (
            <div key={s.id} className="flex items-center">
              <div
                className={`flex items-center justify-center w-8 h-8 rounded-full border-2 ${
                  step >= s.id
                    ? 'bg-primary border-primary text-primary-foreground'
                    : 'border-muted-foreground text-muted-foreground'
                }`}
              >
                <s.icon className="h-4 w-4" />
              </div>
              {index < STEPS.length - 1 && (
                <div className={`w-12 h-0.5 mx-1 ${step > s.id ? 'bg-primary' : 'bg-muted'}`} />
              )}
            </div>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-1">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
            renderStep()
          )}
        </div>

        <DialogFooter className="flex justify-between mt-4">
          <Button
            variant="outline"
            onClick={() => setStep(step - 1)}
            disabled={step === 1}
          >
            <ChevronLeft className="h-4 w-4 mr-1" />
            Back
          </Button>
          {step < 5 ? (
            <Button onClick={() => setStep(step + 1)}>
              Next
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          ) : (
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
