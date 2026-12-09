import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Calendar, Clock, User, MapPin, ClipboardList } from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';

interface ScheduledInspection {
  id: string;
  type: string;
  scheduled_at: string;
  property_id: string;
  report_number: number | null;
  workflow_state: string;
  assigned_user: {
    id: string;
    name: string;
    surname: string | null;
    avatar_url: string | null;
    email: string;
  } | null;
  property: {
    address_line1: string;
    city: string;
    postcode: string | null;
  };
}

interface TenantUpcomingInspectionsProps {
  tenantUserId: string;
  propertyIds: string[];
}

export const TenantUpcomingInspections = ({ tenantUserId, propertyIds }: TenantUpcomingInspectionsProps) => {
  const [inspections, setInspections] = useState<ScheduledInspection[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadUpcomingInspections();
  }, [propertyIds]);

  const loadUpcomingInspections = async () => {
    if (propertyIds.length === 0) {
      setLoading(false);
      return;
    }

    try {
      // Fetch scheduled reports for tenant's properties that are not finalized
      const { data: reports, error } = await supabase
        .from('reports')
        .select(`
          id,
          type,
          scheduled_at,
          property_id,
          report_number,
          workflow_state,
          assigned_user_id,
          property:properties(
            address_line1,
            city,
            postcode
          )
        `)
        .in('property_id', propertyIds)
        .not('scheduled_at', 'is', null)
        .neq('status', 'finalized')
        .gte('scheduled_at', new Date().toISOString())
        .order('scheduled_at', { ascending: true });

      if (error) {
        console.error('Error loading inspections:', error);
        setLoading(false);
        return;
      }

      // Fetch assigned user details for each report
      const inspectionsWithUsers: ScheduledInspection[] = [];
      
      for (const report of reports || []) {
        let assignedUser = null;
        
        if (report.assigned_user_id) {
          const { data: userData } = await supabase
            .from('profiles')
            .select('id, name, surname, avatar_url, email')
            .eq('id', report.assigned_user_id)
            .single();
          
          assignedUser = userData;
        }

        inspectionsWithUsers.push({
          id: report.id,
          type: report.type,
          scheduled_at: report.scheduled_at!,
          property_id: report.property_id,
          report_number: report.report_number,
          workflow_state: report.workflow_state || 'pending',
          assigned_user: assignedUser,
          property: Array.isArray(report.property) ? report.property[0] : report.property
        });
      }

      setInspections(inspectionsWithUsers);
    } catch (error) {
      console.error('Error loading upcoming inspections:', error);
    } finally {
      setLoading(false);
    }
  };

  const getTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      check_in: 'Check-in',
      check_out: 'Check-out',
      interim: 'Interim',
      snagging: 'Snagging'
    };
    return labels[type] || type;
  };

  const getInitials = (name: string, surname?: string | null) => {
    const parts = [name, surname].filter(Boolean);
    return parts.map(p => p?.[0]).join('').toUpperCase() || 'U';
  };

  if (loading) {
    return (
      <div className="space-y-4">
        {[1, 2].map(i => (
          <Card key={i}>
            <CardContent className="py-4">
              <div className="flex items-start gap-4">
                <Skeleton className="h-12 w-12 rounded-full" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-3 w-1/2" />
                  <Skeleton className="h-3 w-1/4" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (inspections.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <Calendar className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
          <h3 className="text-lg font-semibold mb-2">No Upcoming Inspections</h3>
          <p className="text-muted-foreground">
            You don't have any scheduled property inspections at this time.
            We'll notify you when an inspection is scheduled.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {inspections.map((inspection) => {
        const scheduledDate = new Date(inspection.scheduled_at);
        const isToday = scheduledDate.toDateString() === new Date().toDateString();
        const timeUntil = formatDistanceToNow(scheduledDate, { addSuffix: true });

        return (
          <Card key={inspection.id} className="overflow-hidden">
            {isToday && (
              <div className="bg-primary px-4 py-1">
                <span className="text-xs font-medium text-primary-foreground">
                  Today's Inspection
                </span>
              </div>
            )}
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <ClipboardList className="h-5 w-5" />
                    {getTypeLabel(inspection.type)} Inspection
                    {inspection.report_number && (
                      <Badge variant="secondary">#{inspection.report_number}</Badge>
                    )}
                  </CardTitle>
                  <CardDescription className="flex items-center gap-1 mt-1">
                    <MapPin className="h-3 w-3" />
                    {inspection.property.address_line1}, {inspection.property.city}
                    {inspection.property.postcode && `, ${inspection.property.postcode}`}
                  </CardDescription>
                </div>
                <Badge variant={isToday ? "default" : "outline"}>
                  {timeUntil}
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                {/* Date and Time */}
                <div className="flex items-center gap-4 text-sm">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Calendar className="h-4 w-4" />
                    <span>{format(scheduledDate, 'EEEE, MMMM d, yyyy')}</span>
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Clock className="h-4 w-4" />
                    <span>{format(scheduledDate, 'h:mm a')}</span>
                  </div>
                </div>

                {/* Inspector Info */}
                {inspection.assigned_user ? (
                  <div className="flex items-center gap-3 bg-secondary/50 rounded-lg px-3 py-2">
                    <Avatar className="h-10 w-10 border border-border">
                      <AvatarImage 
                        src={inspection.assigned_user.avatar_url || undefined} 
                        alt={inspection.assigned_user.name} 
                      />
                      <AvatarFallback className="text-xs bg-primary/10">
                        {getInitials(inspection.assigned_user.name, inspection.assigned_user.surname)}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium">
                        {inspection.assigned_user.name} {inspection.assigned_user.surname || ''}
                      </p>
                      <p className="text-xs text-muted-foreground">Inspector</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-muted-foreground text-sm">
                    <User className="h-4 w-4" />
                    <span>Inspector not yet assigned</span>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
};
