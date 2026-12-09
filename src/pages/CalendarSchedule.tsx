import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Calendar as CalendarIcon, LogOut, Wand2, CheckCircle2, Clock, X, Trash2, MapPin, Search, Pencil } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { useUserRole } from '@/hooks/useUserRole';
import { Calendar, dateFnsLocalizer, Event } from 'react-big-calendar';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import { format, parse, startOfWeek, getDay } from 'date-fns';
import { enUS } from 'date-fns/locale';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/AppSidebar';

import { NotificationBell } from '@/components/NotificationBell';
import { Logo } from '@/components/Logo';
import { AutoScheduleWizard } from '@/components/AutoScheduleWizard';
import { RouteDetailsPanel } from '@/components/RouteDetailsPanel';

const locales = {
  'en-US': enUS,
};

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek,
  getDay,
  locales,
});

interface Property {
  id: string;
  address_line1: string;
  city: string;
}

interface TeamMember {
  id: string;
  name: string;
}

interface CalendarEvent extends Event {
  id: string;
  title: string;
  start: Date;
  end: Date;
  resource: {
    scheduleEventId: string;
    propertyId: string;
    propertyAddress: string;
    propertyCity: string;
    assignedUserId: string;
    assignedUserName: string;
    status: string;
    isDraft: boolean;
    routeDayId?: string;
    driveMinutes?: number;
    serviceMinutes?: number;
    sequenceIndex?: number;
  };
}

interface RouteDay {
  id: string;
  clerk_id: string;
  clerk_name: string;
  route_date: string;
  total_drive_minutes: number;
  total_service_minutes: number;
  total_stops: number;
  status: string;
  stops: Array<{
    id: string;
    property_id: string;
    property_address: string;
    property_city: string;
    start_time: string;
    end_time: string;
    sequence_index: number;
    drive_minutes_from_previous: number;
    service_minutes: number;
    status: string;
  }>;
}

const CalendarSchedule = () => {
  const navigate = useNavigate();
  const { hasElevatedRole, loading: roleLoading, orgId, role } = useUserRole();
  const [properties, setProperties] = useState<Property[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [autoScheduleOpen, setAutoScheduleOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<{ start: Date; end: Date } | null>(null);
  const [selectedRouteDay, setSelectedRouteDay] = useState<RouteDay | null>(null);
  const [hasDrafts, setHasDrafts] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [eventDetailsOpen, setEventDetailsOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editFormData, setEditFormData] = useState({
    date: '',
    time: '',
    assignedUserId: '',
    serviceMinutes: 60,
  });
  const [formData, setFormData] = useState({
    propertyId: '',
    assignedUserId: '',
    type: 'check_in' as 'check_in' | 'check_out',
  });

  // Allow clerks/inspectors to view (read-only), only elevated roles can edit
  const canEdit = hasElevatedRole;

  useEffect(() => {
    if (orgId) {
      loadData();
    }
  }, [orgId]);

  const loadData = async () => {
    try {
      if (!orgId) return;

      // Load properties
      const { data: propertiesData } = await supabase
        .from('properties')
        .select('id, address_line1, city')
        .eq('org_id', orgId)
        .order('address_line1');

      setProperties(propertiesData || []);

      // Load team members
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, name')
        .eq('org_id', orgId)
        .order('name');

      setTeamMembers(profiles || []);

      const allEvents: CalendarEvent[] = [];

      // Load schedule events only (visits-only calendar)
      const { data: scheduleEventsData } = await supabase
        .from('schedule_events' as any)
        .select(`
          id,
          start_time,
          end_time,
          status,
          sequence_index,
          drive_minutes_from_previous,
          service_minutes,
          route_day_id,
          property:properties(id, address_line1, city),
          clerk:profiles!clerk_id(id, name)
        `)
        .eq('org_id', orgId)
        .order('start_time');

      let draftsExist = false;

      if (scheduleEventsData) {
        (scheduleEventsData as any[]).forEach((event: any) => {
          if (event.status === 'draft') draftsExist = true;
          
          allEvents.push({
            id: `schedule-${event.id}`,
            title: `${event.property?.address_line1 || 'Unknown'} - ${event.clerk?.name || 'Unassigned'}`,
            start: new Date(event.start_time),
            end: new Date(event.end_time),
            resource: {
              scheduleEventId: event.id,
              propertyId: event.property?.id || '',
              propertyAddress: event.property?.address_line1 || 'Unknown',
              propertyCity: event.property?.city || '',
              assignedUserId: event.clerk?.id || '',
              assignedUserName: event.clerk?.name || 'Unassigned',
              status: event.status,
              isDraft: event.status === 'draft',
              routeDayId: event.route_day_id,
              driveMinutes: event.drive_minutes_from_previous,
              serviceMinutes: event.service_minutes,
              sequenceIndex: event.sequence_index,
            },
          });
        });
      }

      setHasDrafts(draftsExist);
      setEvents(allEvents);
    } catch (error) {
      console.error('Error loading data:', error);
      toast.error('Failed to load schedule data');
    } finally {
      setLoading(false);
    }
  };

  const loadRouteDay = async (routeDayId: string) => {
    try {
      const { data: routeDay } = await supabase
        .from('route_days' as any)
        .select(`
          id,
          clerk_id,
          route_date,
          total_drive_minutes,
          total_service_minutes,
          total_stops,
          status,
          clerk:profiles!clerk_id(name)
        `)
        .eq('id', routeDayId)
        .single();

      if (!routeDay) return;

      const { data: stops } = await supabase
        .from('schedule_events' as any)
        .select(`
          id,
          property_id,
          start_time,
          end_time,
          sequence_index,
          drive_minutes_from_previous,
          service_minutes,
          status,
          property:properties(address_line1, city)
        `)
        .eq('route_day_id', routeDayId)
        .order('sequence_index');

      setSelectedRouteDay({
        id: (routeDay as any).id,
        clerk_id: (routeDay as any).clerk_id,
        clerk_name: (routeDay as any).clerk?.name || 'Unknown',
        route_date: (routeDay as any).route_date,
        total_drive_minutes: (routeDay as any).total_drive_minutes || 0,
        total_service_minutes: (routeDay as any).total_service_minutes || 0,
        total_stops: (routeDay as any).total_stops || 0,
        status: (routeDay as any).status,
        stops: ((stops as any[]) || []).map((s: any) => ({
          id: s.id,
          property_id: s.property_id,
          property_address: s.property?.address_line1 || 'Unknown',
          property_city: s.property?.city || '',
          start_time: s.start_time,
          end_time: s.end_time,
          sequence_index: s.sequence_index,
          drive_minutes_from_previous: s.drive_minutes_from_previous || 0,
          service_minutes: s.service_minutes || 60,
          status: s.status,
        })),
      });
    } catch (error) {
      console.error('Error loading route day:', error);
    }
  };

  const handleSelectSlot = useCallback(({ start, end }: { start: Date; end: Date }) => {
    setSelectedSlot({ start, end });
    setDialogOpen(true);
  }, []);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      if (!selectedSlot || !orgId) return;

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { error } = await supabase.from('reports').insert({
        org_id: orgId,
        property_id: formData.propertyId,
        type: formData.type,
        status: 'draft',
        assigned_user_id: formData.assignedUserId,
        scheduled_at: selectedSlot.start.toISOString(),
        created_by: user.id,
      });

      if (error) throw error;

      toast.success('Inspection scheduled successfully');
      setDialogOpen(false);
      setFormData({
        propertyId: '',
        assignedUserId: '',
        type: 'check_in',
      });
      loadData();
    } catch (error: any) {
      console.error('Error scheduling inspection:', error);
      toast.error('Failed to schedule inspection');
    }
  };

  const handleSelectEvent = (event: CalendarEvent) => {
    setSelectedEvent(event);
    setIsEditing(false);
    // Pre-populate edit form
    setEditFormData({
      date: format(event.start, 'yyyy-MM-dd'),
      time: format(event.start, 'HH:mm'),
      assignedUserId: event.resource.assignedUserId,
      serviceMinutes: event.resource.serviceMinutes || 60,
    });
    setEventDetailsOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!selectedEvent) return;
    
    setSavingEdit(true);
    try {
      const startDateTime = new Date(`${editFormData.date}T${editFormData.time}`);
      const endDateTime = new Date(startDateTime.getTime() + editFormData.serviceMinutes * 60000);

      const { error } = await supabase
        .from('schedule_events' as any)
        .update({
          start_time: startDateTime.toISOString(),
          end_time: endDateTime.toISOString(),
          clerk_id: editFormData.assignedUserId,
          service_minutes: editFormData.serviceMinutes,
        })
        .eq('id', selectedEvent.resource.scheduleEventId);
      
      if (error) throw error;
      
      toast.success('Event updated successfully');
      setIsEditing(false);
      setEventDetailsOpen(false);
      loadData();
    } catch (error: any) {
      console.error('Error updating event:', error);
      toast.error('Failed to update event');
    } finally {
      setSavingEdit(false);
    }
  };

  // Filter events based on search query
  const filteredEvents = searchQuery
    ? events.filter(e => 
        e.resource.propertyAddress.toLowerCase().includes(searchQuery.toLowerCase()) ||
        e.resource.propertyCity.toLowerCase().includes(searchQuery.toLowerCase()) ||
        e.resource.assignedUserName.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : events;

  const handleMarkCompleted = async () => {
    if (!selectedEvent) return;
    
    try {
      const { error } = await supabase
        .from('schedule_events' as any)
        .update({ status: 'completed' })
        .eq('id', selectedEvent.resource.scheduleEventId);
      
      if (error) throw error;
      
      toast.success('Event marked as completed');
      setEventDetailsOpen(false);
      loadData();
    } catch (error: any) {
      console.error('Error marking as completed:', error);
      toast.error('Failed to mark as completed');
    }
  };

  const handleDeleteEvent = async () => {
    if (!selectedEvent) return;
    
    try {
      const { error } = await supabase
        .from('schedule_events' as any)
        .delete()
        .eq('id', selectedEvent.resource.scheduleEventId);
      
      if (error) throw error;
      
      toast.success('Event deleted successfully');
      setDeleteConfirmOpen(false);
      setEventDetailsOpen(false);
      loadData();
    } catch (error: any) {
      console.error('Error deleting event:', error);
      toast.error('Failed to delete event');
    }
  };

  const handleApplyAllDrafts = async () => {
    try {
      const { error } = await supabase.functions.invoke('apply-schedule', {
        body: { action: 'apply_all', org_id: orgId }
      });

      if (error) throw error;

      toast.success('All draft schedules applied');
      loadData();
      setSelectedRouteDay(null);
    } catch (error: any) {
      console.error('Error applying drafts:', error);
      toast.error(error.message || 'Failed to apply schedules');
    }
  };

  const handleDiscardAllDrafts = async () => {
    try {
      const { error } = await supabase.functions.invoke('discard-schedule', {
        body: { org_id: orgId }
      });

      if (error) throw error;

      toast.success('All draft schedules discarded');
      loadData();
      setSelectedRouteDay(null);
    } catch (error: any) {
      console.error('Error discarding drafts:', error);
      toast.error(error.message || 'Failed to discard schedules');
    }
  };

  const handleApplyRouteDay = async (routeDayId: string) => {
    try {
      const { error } = await supabase.functions.invoke('apply-schedule', {
        body: { action: 'apply_selected', org_id: orgId, route_day_ids: [routeDayId] }
      });

      if (error) throw error;

      toast.success('Route applied successfully');
      loadData();
      setSelectedRouteDay(null);
    } catch (error: any) {
      console.error('Error applying route:', error);
      toast.error(error.message || 'Failed to apply route');
    }
  };

  const handleDiscardRouteDay = async (routeDayId: string) => {
    try {
      const { error } = await supabase.functions.invoke('discard-schedule', {
        body: { org_id: orgId, route_day_ids: [routeDayId] }
      });

      if (error) throw error;

      toast.success('Route discarded');
      loadData();
      setSelectedRouteDay(null);
    } catch (error: any) {
      console.error('Error discarding route:', error);
      toast.error(error.message || 'Failed to discard route');
    }
  };

  if (roleLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error('Error signing out');
    } else {
      navigate('/');
    }
  };

  const eventStyleGetter = (event: CalendarEvent) => {
    const isDraft = event.resource.isDraft;
    const status = event.resource.status;

    let backgroundColor = 'hsl(var(--primary))';
    let borderStyle = 'solid';
    let opacity = 0.9;

    if (status === 'completed') {
      backgroundColor = 'hsl(142.1 76.2% 36.3%)'; // green
    } else if (status === 'in_progress') {
      backgroundColor = 'hsl(47.9 95.8% 53.1%)'; // yellow
    } else if (isDraft) {
      backgroundColor = 'hsl(var(--muted-foreground))';
      borderStyle = 'dashed';
      opacity = 0.6;
    }

    return {
      style: {
        backgroundColor,
        borderRadius: '4px',
        opacity,
        color: 'white',
        border: isDraft ? '2px dashed hsl(var(--primary))' : '0px',
        borderStyle,
        display: 'block',
      },
    };
  };

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-gradient-to-br from-background via-background to-secondary/10">
        <AppSidebar />
        
        <div className="flex-1 flex flex-col min-w-0">
          {/* Header */}
          <header className="border-b bg-background/80 backdrop-blur-sm sticky top-0 z-50">
            <div className="px-3 sm:px-4 lg:container lg:mx-auto h-14 sm:h-16 flex items-center justify-between">
              <div className="flex items-center gap-2 sm:gap-4">
                <SidebarTrigger />
                <div className="hidden sm:flex items-center cursor-pointer" onClick={() => navigate('/dashboard')}>
                  <Logo className="h-8 sm:h-10" />
                </div>
              </div>
              <div className="flex items-center gap-2 sm:gap-4">
                <NotificationBell />
                <Button variant="ghost" size="sm" onClick={handleSignOut} className="px-2 sm:px-3">
                  <LogOut className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Sign Out</span>
                </Button>
              </div>
            </div>
          </header>

          <div className="flex-1 flex flex-col lg:flex-row">
            <div className="flex-1 px-3 sm:px-4 lg:container lg:mx-auto py-4 sm:py-6 lg:py-8">
              <div className="space-y-4 sm:space-y-6 lg:space-y-8">
                <div className="flex flex-col sm:flex-row justify-between items-start gap-3 sm:gap-4">
                  <div>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold mb-1 sm:mb-2 flex items-center gap-2">
                      <CalendarIcon className="h-6 w-6 sm:h-8 sm:w-8" />
                      Inspection Calendar
                    </h1>
                    <p className="text-sm sm:text-base text-muted-foreground">
                      Schedule and manage inspections for your team
                    </p>
                  </div>
                  {canEdit && (
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      {hasDrafts && (
                        <>
                          <Button variant="outline" size="sm" onClick={handleDiscardAllDrafts} className="flex-1 sm:flex-none h-9">
                            <X className="h-4 w-4 sm:mr-1" />
                            <span className="hidden sm:inline">Discard</span>
                          </Button>
                          <Button variant="secondary" size="sm" onClick={handleApplyAllDrafts} className="flex-1 sm:flex-none h-9">
                            <CheckCircle2 className="h-4 w-4 sm:mr-1" />
                            <span className="hidden sm:inline">Apply</span>
                          </Button>
                        </>
                      )}
                      <Button onClick={() => setAutoScheduleOpen(true)} size="sm" className="flex-1 sm:flex-none h-9">
                        <Wand2 className="h-4 w-4 sm:mr-2" />
                        <span className="hidden sm:inline">Auto-schedule</span>
                        <span className="sm:hidden">Auto</span>
                      </Button>
                    </div>
                  )}
                </div>

                {/* Legend */}
                <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs sm:text-sm">
                  <div className="flex items-center gap-1 sm:gap-2">
                    <div className="w-3 h-3 sm:w-4 sm:h-4 rounded bg-primary" />
                    <span>Confirmed</span>
                  </div>
                  <div className="flex items-center gap-1 sm:gap-2">
                    <div className="w-3 h-3 sm:w-4 sm:h-4 rounded bg-muted-foreground border-2 border-dashed border-primary opacity-60" />
                    <span>Draft</span>
                  </div>
                  <div className="flex items-center gap-1 sm:gap-2">
                    <div className="w-3 h-3 sm:w-4 sm:h-4 rounded" style={{ backgroundColor: 'hsl(142.1 76.2% 36.3%)' }} />
                    <span>Completed</span>
                  </div>
                </div>

                <Card>
                  <CardHeader className="p-4 sm:p-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                      <div>
                        <CardTitle className="text-base sm:text-lg">Team Schedule</CardTitle>
                        <CardDescription className="text-xs sm:text-sm">
                          {canEdit 
                            ? 'Click on any time slot to schedule a new inspection'
                            : 'View your assigned inspections and schedule'
                          }
                        </CardDescription>
                      </div>
                      <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          placeholder="Search..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="pl-9 h-9"
                        />
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-2 sm:p-4 lg:p-6 pt-0">
                    {searchQuery && (
                      <div className="mb-3 sm:mb-4 text-xs sm:text-sm text-muted-foreground">
                        Showing {filteredEvents.length} of {events.length} events matching "{searchQuery}"
                      </div>
                    )}
                    <div className="h-[400px] sm:h-[500px] lg:h-[600px] overflow-x-auto">
                      <div className="min-w-[600px] h-full">
                        <Calendar
                          localizer={localizer}
                          events={filteredEvents}
                          startAccessor="start"
                          endAccessor="end"
                          onSelectSlot={canEdit ? handleSelectSlot : undefined}
                          onSelectEvent={handleSelectEvent}
                          selectable={canEdit}
                          views={['month', 'week', 'day']}
                          defaultView="week"
                          step={30}
                          showMultiDayTimes
                          eventPropGetter={eventStyleGetter}
                          scrollToTime={new Date(1970, 1, 1, 8, 0, 0)}
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Schedule New Inspection</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleSchedule} className="space-y-4">
                    <div>
                      <Label>Date & Time</Label>
                      <Input
                        value={selectedSlot ? format(selectedSlot.start, 'PPpp') : ''}
                        disabled
                      />
                    </div>
                    <div>
                      <Label htmlFor="property">Property</Label>
                      <Select
                        value={formData.propertyId}
                        onValueChange={(value) => setFormData({ ...formData, propertyId: value })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select property" />
                        </SelectTrigger>
                        <SelectContent>
                          {properties.map((property) => (
                            <SelectItem key={property.id} value={property.id}>
                              {property.address_line1}, {property.city}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="assignee">Assign To</Label>
                      <Select
                        value={formData.assignedUserId}
                        onValueChange={(value) => setFormData({ ...formData, assignedUserId: value })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select team member" />
                        </SelectTrigger>
                        <SelectContent>
                          {teamMembers.map((member) => (
                            <SelectItem key={member.id} value={member.id}>
                              {member.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="type">Inspection Type</Label>
                      <Select
                        value={formData.type}
                        onValueChange={(value: 'check_in' | 'check_out') =>
                          setFormData({ ...formData, type: value })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="check_in">Check In</SelectItem>
                          <SelectItem value="check_out">Check Out</SelectItem>
                          <SelectItem value="technical_machinery">Technical Machinery</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <Button type="submit" className="w-full">
                      Schedule Inspection
                    </Button>
                  </form>
                </DialogContent>
              </Dialog>

              <AutoScheduleWizard
                open={autoScheduleOpen}
                onOpenChange={setAutoScheduleOpen}
                orgId={orgId || ''}
                onScheduleCreated={loadData}
              />

              {/* Event Details Dialog */}
              <Dialog open={eventDetailsOpen} onOpenChange={(open) => {
                setEventDetailsOpen(open);
                if (!open) setIsEditing(false);
              }}>
                <DialogContent className="sm:max-w-md">
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                      <CalendarIcon className="h-5 w-5" />
                      {isEditing ? 'Edit Event' : 'Event Details'}
                    </DialogTitle>
                  </DialogHeader>
                  {selectedEvent && (
                    <div className="space-y-4">
                      {isEditing ? (
                        // Edit Form
                        <div className="space-y-4">
                          <div className="space-y-2">
                            <Label>Property</Label>
                            <Input
                              value={`${selectedEvent.resource.propertyAddress}, ${selectedEvent.resource.propertyCity}`}
                              disabled
                              className="bg-muted"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <Label>Date</Label>
                              <Input
                                type="date"
                                value={editFormData.date}
                                onChange={(e) => setEditFormData({ ...editFormData, date: e.target.value })}
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>Time</Label>
                              <Input
                                type="time"
                                value={editFormData.time}
                                onChange={(e) => setEditFormData({ ...editFormData, time: e.target.value })}
                              />
                            </div>
                          </div>
                          <div className="space-y-2">
                            <Label>Assigned To</Label>
                            <Select
                              value={editFormData.assignedUserId}
                              onValueChange={(value) => setEditFormData({ ...editFormData, assignedUserId: value })}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Select team member" />
                              </SelectTrigger>
                              <SelectContent>
                                {teamMembers.map((member) => (
                                  <SelectItem key={member.id} value={member.id}>
                                    {member.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label>Duration (minutes)</Label>
                            <Input
                              type="number"
                              value={editFormData.serviceMinutes}
                              onChange={(e) => setEditFormData({ ...editFormData, serviceMinutes: parseInt(e.target.value) || 60 })}
                            />
                          </div>
                          <div className="flex gap-2 pt-4">
                            <Button variant="outline" onClick={() => setIsEditing(false)} className="flex-1">
                              Cancel
                            </Button>
                            <Button onClick={handleSaveEdit} disabled={savingEdit} className="flex-1">
                              {savingEdit ? 'Saving...' : 'Save Changes'}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        // View Mode
                        <>
                          <div className="space-y-3">
                            <div className="flex items-start gap-3">
                              <MapPin className="h-5 w-5 text-muted-foreground mt-0.5" />
                              <div>
                                <p className="font-medium">{selectedEvent.resource.propertyAddress}</p>
                                <p className="text-sm text-muted-foreground">{selectedEvent.resource.propertyCity}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <Clock className="h-5 w-5 text-muted-foreground" />
                              <div>
                                <p className="font-medium">{format(selectedEvent.start, 'PPP')}</p>
                                <p className="text-sm text-muted-foreground">
                                  {format(selectedEvent.start, 'p')} - {format(selectedEvent.end, 'p')}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="h-5 w-5 flex items-center justify-center">
                                <div className="h-3 w-3 rounded-full bg-primary" />
                              </div>
                              <p>{selectedEvent.resource.assignedUserName}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant={selectedEvent.resource.isDraft ? 'secondary' : selectedEvent.resource.status === 'completed' ? 'default' : 'outline'}>
                                {selectedEvent.resource.isDraft ? 'Draft' : selectedEvent.resource.status}
                              </Badge>
                            </div>
                          </div>
                          
                          {canEdit && (
                            <div className="flex flex-col gap-2 pt-4 border-t">
                              <Button onClick={() => setIsEditing(true)} variant="outline" className="w-full">
                                <Pencil className="h-4 w-4 mr-2" />
                                Edit Event
                              </Button>
                              {selectedEvent.resource.status !== 'completed' && (
                                <Button onClick={handleMarkCompleted} variant="secondary" className="w-full">
                                  <CheckCircle2 className="h-4 w-4 mr-2" />
                                  Mark as Completed
                                </Button>
                              )}
                              <Button 
                                onClick={() => setDeleteConfirmOpen(true)} 
                                variant="destructive" 
                                className="w-full"
                              >
                                <Trash2 className="h-4 w-4 mr-2" />
                                Delete Event
                              </Button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </DialogContent>
              </Dialog>

              {/* Delete Confirmation Dialog */}
              <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete Event</AlertDialogTitle>
                    <AlertDialogDescription>
                      Are you sure you want to delete this scheduled event? This action cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDeleteEvent} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                      Delete
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>

            {/* Route Details Side Panel */}
            {selectedRouteDay && (
              <RouteDetailsPanel
                routeDay={selectedRouteDay}
                onClose={() => setSelectedRouteDay(null)}
                onApply={handleApplyRouteDay}
                onDiscard={handleDiscardRouteDay}
              />
            )}
          </div>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default CalendarSchedule;
