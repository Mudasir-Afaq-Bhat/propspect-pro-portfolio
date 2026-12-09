import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { ArrowLeft, Calendar as CalendarIcon, MapPin, Clock, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { useUserRole } from '@/hooks/useUserRole';

interface ScheduledReport {
  id: string;
  scheduled_at: string;
  type: string;
  status: string;
  property: {
    address_line1: string;
    city: string;
    postcode: string | null;
  };
}

const MySchedule = () => {
  const navigate = useNavigate();
  const { isClerk, isInspector, isAdmin, loading: roleLoading } = useUserRole();
  const [scheduledReports, setScheduledReports] = useState<ScheduledReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedReport, setSelectedReport] = useState<ScheduledReport | null>(null);

  useEffect(() => {
    if (!roleLoading && !isClerk && !isInspector && !isAdmin) {
      navigate('/dashboard');
      toast.error('This page is for clerks and inspectors only.');
    }
  }, [isClerk, isInspector, isAdmin, roleLoading, navigate]);

  useEffect(() => {
    loadMySchedule();
  }, []);

  const loadMySchedule = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        navigate('/auth');
        return;
      }

      // Load reports assigned to this user
      const { data: reportsData } = await supabase
        .from('reports')
        .select(`
          id,
          scheduled_at,
          type,
          status,
          property:properties(address_line1, city, postcode)
        `)
        .eq('assigned_user_id', user.id)
        .not('scheduled_at', 'is', null)
        .gte('scheduled_at', new Date().toISOString())
        .order('scheduled_at');

      setScheduledReports(reportsData || []);
    } catch (error) {
      console.error('Error loading schedule:', error);
      toast.error('Failed to load your schedule');
    } finally {
      setLoading(false);
    }
  };

  const handleMapClick = (property: any) => {
    const address = `${property.address_line1}, ${property.city}${property.postcode ? ' ' + property.postcode : ''}`;
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
    window.open(mapsUrl, '_blank', 'noopener,noreferrer');
  };

  if (roleLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="px-3 sm:px-4 lg:container lg:mx-auto py-4 sm:py-6 lg:py-8">
        <div className="mb-4 sm:mb-6">
          <Button variant="ghost" onClick={() => navigate('/dashboard')} size="sm" className="h-9">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Dashboard
          </Button>
        </div>

        <div className="space-y-4 sm:space-y-6 lg:space-y-8">
          <div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold mb-1 sm:mb-2 flex items-center gap-2">
              <CalendarIcon className="h-6 w-6 sm:h-8 sm:w-8" />
              My Schedule
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground">
              Your upcoming inspection assignments
            </p>
          </div>

          <div className="grid gap-3 sm:gap-4">
            {scheduledReports.length === 0 ? (
              <Card>
                <CardContent className="py-8 sm:py-12 text-center text-sm sm:text-base text-muted-foreground">
                  No upcoming inspections assigned to you.
                </CardContent>
              </Card>
            ) : (
              scheduledReports.map((report) => (
                <Card key={report.id} className="hover:shadow-md transition-shadow">
                  <CardHeader className="p-4 sm:p-6">
                    <div className="flex flex-col sm:flex-row justify-between items-start gap-3 sm:gap-4">
                      <div className="flex-1 min-w-0">
                        <CardTitle className="text-base sm:text-lg flex items-center gap-2 flex-wrap">
                          <span className="truncate">{report.property.address_line1}, {report.property.city}</span>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleMapClick(report.property)}
                            className="h-6 w-6 flex-shrink-0"
                          >
                            <MapPin className="h-4 w-4" />
                          </Button>
                        </CardTitle>
                        <CardDescription className="text-xs sm:text-sm">
                          {report.type === 'check_in' ? 'Check In' : 'Check Out'} Inspection
                        </CardDescription>
                      </div>
                      <div className="flex flex-row sm:flex-col items-center sm:items-end gap-2 w-full sm:w-auto justify-between sm:justify-start">
                        <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground">
                          <CalendarIcon className="h-3 w-3 sm:h-4 sm:w-4" />
                          <span className="whitespace-nowrap">
                            {new Date(report.scheduled_at).toLocaleDateString()} at{' '}
                            {new Date(report.scheduled_at).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <span className={`text-xs sm:text-sm font-medium px-2 sm:px-3 py-1 rounded-full whitespace-nowrap ${
                          report.status === 'completed'
                            ? 'bg-green-100 text-green-700'
                            : report.status === 'in_progress'
                            ? 'bg-yellow-100 text-yellow-700'
                            : 'bg-blue-100 text-blue-700'
                        }`}>
                          {report.status.replace('_', ' ').charAt(0).toUpperCase() + report.status.slice(1)}
                        </span>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-4 sm:p-6 pt-0">
                    <Button
                      variant="outline"
                      onClick={() =>
                        report.status === 'draft'
                          ? setSelectedReport(report)
                          : navigate(`/report/${report.id}`)
                      }
                      className="w-full sm:w-auto h-10"
                    >
                      {report.status === 'draft' ? 'Start Inspection' : 'View Report'}
                    </Button>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      </div>

      <Dialog open={!!selectedReport} onOpenChange={(open) => !open && setSelectedReport(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Inspection Details</DialogTitle>
            <DialogDescription>
              Please review the inspection details before starting.
            </DialogDescription>
          </DialogHeader>
          {selectedReport && (
            <div className="space-y-4 py-2">
              <div className="flex items-start gap-3">
                <MapPin className="h-5 w-5 text-muted-foreground mt-0.5 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-muted-foreground">Location</p>
                  <p className="font-medium">
                    {selectedReport.property.address_line1}, {selectedReport.property.city}
                    {selectedReport.property.postcode ? ` ${selectedReport.property.postcode}` : ''}
                  </p>
                  <Button
                    variant="link"
                    size="sm"
                    className="h-auto p-0 mt-1"
                    onClick={() => handleMapClick(selectedReport.property)}
                  >
                    Open in Maps
                  </Button>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CalendarIcon className="h-5 w-5 text-muted-foreground mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-xs text-muted-foreground">Date</p>
                  <p className="font-medium">
                    {new Date(selectedReport.scheduled_at).toLocaleDateString(undefined, {
                      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
                    })}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="h-5 w-5 text-muted-foreground mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-xs text-muted-foreground">Time</p>
                  <p className="font-medium">
                    {new Date(selectedReport.scheduled_at).toLocaleTimeString([], {
                      hour: '2-digit', minute: '2-digit',
                    })}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <FileText className="h-5 w-5 text-muted-foreground mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-xs text-muted-foreground">Inspection Type</p>
                  <p className="font-medium">
                    {selectedReport.type === 'check_in' ? 'Check In'
                      : selectedReport.type === 'check_out' ? 'Check Out'
                      : selectedReport.type.replace(/_/g, ' ')}
                  </p>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedReport(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (selectedReport) navigate(`/report/${selectedReport.id}`);
              }}
            >
              Start Inspection
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MySchedule;
