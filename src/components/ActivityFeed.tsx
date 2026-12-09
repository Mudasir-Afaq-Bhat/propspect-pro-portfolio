import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDistanceToNow } from 'date-fns';
import { FileText, Building2, Users, Edit, Trash, Plus, CheckCircle } from 'lucide-react';
import { useUserRole } from '@/hooks/useUserRole';

interface AuditEntry {
  id: string;
  entity_type: string;
  action: string;
  created_at: string;
  metadata_json: any;
}

const getActivityIcon = (entityType: string, action: string) => {
  if (action === 'create') return Plus;
  if (action === 'update') return Edit;
  if (action === 'delete') return Trash;
  if (action === 'finalize') return CheckCircle;
  
  switch (entityType) {
    case 'report':
      return FileText;
    case 'property':
      return Building2;
    case 'user':
      return Users;
    default:
      return FileText;
  }
};

const getActivityMessage = (audit: AuditEntry): string => {
  const { entity_type, action } = audit;
  
  if (entity_type === 'report') {
    if (action === 'create') return 'created a new report';
    if (action === 'update') return 'updated a report';
    if (action === 'finalize') return 'finalized a report';
  }
  
  if (entity_type === 'property') {
    if (action === 'create') return 'added a new property';
    if (action === 'update') return 'updated property details';
  }
  
  if (entity_type === 'user') {
    if (action === 'create') return 'joined the organization';
    if (action === 'invitation_accepted') return 'accepted an invitation';
  }
  
  return `${action} ${entity_type}`;
};

export function ActivityFeed() {
  const [activities, setActivities] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const { orgId, loading: roleLoading } = useUserRole();

  const loadActivities = async (currentOrgId: string | null) => {
    try {
      if (!currentOrgId) {
        setActivities([]);
        return;
      }

      const { data: audits } = await supabase
        .from('audits')
        .select('*')
        .eq('org_id', currentOrgId)
        .order('created_at', { ascending: false })
        .limit(10);

      if (audits) setActivities(audits);
    } catch (error) {
      console.error('Error loading activities:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (roleLoading) return;
    loadActivities(orgId);

    const channel = supabase
      .channel('activity-feed-changes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'audits' }, () => {
        loadActivities(orgId);
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [orgId, roleLoading]);

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Recent Activity</CardTitle>
          <CardDescription>Latest updates and changes</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (activities.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Recent Activity</CardTitle>
          <CardDescription>Latest updates and changes</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-muted-foreground">
            No recent activity
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent Activity</CardTitle>
        <CardDescription>Latest updates and changes</CardDescription>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[400px] pr-4">
          <div className="space-y-4">
            {activities.map((activity) => {
              const Icon = getActivityIcon(activity.entity_type, activity.action);
              const message = getActivityMessage(activity);
              
              return (
                <div
                  key={activity.id}
                  className="flex items-start gap-3 p-3 rounded-lg border border-border hover:bg-muted/50 transition-colors"
                >
                  <div className="flex-shrink-0 mt-0.5">
                    <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                      <Icon className="h-4 w-4 text-primary" />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      {message}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {formatDistanceToNow(new Date(activity.created_at), { addSuffix: true })}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
