import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Clock, Play, Eye, CheckCircle2, AlertCircle, XCircle } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useUserRole } from '@/hooks/useUserRole';

type WorkflowState = 'requested' | 'pending' | 'assigned' | 'in_progress' | 'review' | 'completed' | 'cancelled';

interface WorkflowStats {
  pending: number;
  assigned: number;
  in_progress: number;
  review: number;
  completed: number;
  cancelled: number;
}

const stateConfig = {
  pending: {
    label: 'Pending',
    icon: Clock,
    color: 'text-muted-foreground',
    bgColor: 'bg-muted/50',
  },
  assigned: {
    label: 'Assigned',
    icon: AlertCircle,
    color: 'text-blue-500',
    bgColor: 'bg-blue-500/10',
  },
  in_progress: {
    label: 'In Progress',
    icon: Play,
    color: 'text-primary',
    bgColor: 'bg-primary/10',
  },
  review: {
    label: 'In Review',
    icon: Eye,
    color: 'text-orange-500',
    bgColor: 'bg-orange-500/10',
  },
  completed: {
    label: 'Completed',
    icon: CheckCircle2,
    color: 'text-success',
    bgColor: 'bg-success/10',
  },
  cancelled: {
    label: 'Cancelled',
    icon: XCircle,
    color: 'text-destructive',
    bgColor: 'bg-destructive/10',
  },
};

export function WorkflowStatsCards() {
  const [stats, setStats] = useState<WorkflowStats>({
    pending: 0,
    assigned: 0,
    in_progress: 0,
    review: 0,
    completed: 0,
    cancelled: 0,
  });
  const [loading, setLoading] = useState(true);
  const { orgId, loading: roleLoading } = useUserRole();

  const loadStats = async (currentOrgId: string | null) => {
    try {
      if (!currentOrgId) {
        setStats({ pending: 0, assigned: 0, in_progress: 0, review: 0, completed: 0, cancelled: 0 });
        return;
      }

      const newStats: WorkflowStats = {
        pending: 0, assigned: 0, in_progress: 0, review: 0, completed: 0, cancelled: 0,
      };

      for (const state of Object.keys(newStats) as WorkflowState[]) {
        const { count } = await supabase
          .from('reports')
          .select('*', { count: 'exact', head: true })
          .eq('org_id', currentOrgId)
          .eq('workflow_state', state)
          .is('deleted_at', null);

        newStats[state] = count || 0;
      }

      setStats(newStats);
    } catch (error) {
      console.error('Error loading workflow stats:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (roleLoading) return;
    loadStats(orgId);

    const channel = supabase
      .channel('workflow-stats-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reports' }, () => {
        loadStats(orgId);
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [orgId, roleLoading]);

  if (loading) {
    return (
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <Card key={i}>
            <CardHeader className="pb-2">
              <Skeleton className="h-4 w-20" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-12" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
      {(Object.entries(stateConfig) as [WorkflowState, typeof stateConfig.pending][]).map(([state, config]) => {
        const Icon = config.icon;
        return (
          <Card key={state} className="hover:shadow-md transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                {config.label}
              </CardTitle>
              <div className={`h-8 w-8 rounded-full ${config.bgColor} flex items-center justify-center`}>
                <Icon className={`h-4 w-4 ${config.color}`} />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats[state]}</div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
