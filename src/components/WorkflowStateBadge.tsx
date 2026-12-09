import { Badge } from '@/components/ui/badge';
import { CheckCircle2, Clock, Play, Eye, Ban, AlertCircle } from 'lucide-react';

type WorkflowState = 'requested' | 'pending' | 'assigned' | 'in_progress' | 'review' | 'completed' | 'cancelled';

interface WorkflowStateBadgeProps {
  state: WorkflowState;
  className?: string;
}

const stateConfig = {
  requested: {
    label: 'Requested',
    variant: 'outline' as const,
    icon: Clock,
    color: 'text-amber-500'
  },
  pending: {
    label: 'Pending',
    variant: 'secondary' as const,
    icon: Clock,
    color: 'text-muted-foreground'
  },
  assigned: {
    label: 'Assigned',
    variant: 'default' as const,
    icon: AlertCircle,
    color: 'text-blue-500'
  },
  in_progress: {
    label: 'In Progress',
    variant: 'default' as const,
    icon: Play,
    color: 'text-primary'
  },
  review: {
    label: 'In Review',
    variant: 'outline' as const,
    icon: Eye,
    color: 'text-orange-500'
  },
  completed: {
    label: 'Completed',
    variant: 'outline' as const,
    icon: CheckCircle2,
    color: 'text-green-500'
  },
  cancelled: {
    label: 'Cancelled',
    variant: 'destructive' as const,
    icon: Ban,
    color: 'text-destructive'
  }
};

export function WorkflowStateBadge({ state, className }: WorkflowStateBadgeProps) {
  const config = stateConfig[state] || stateConfig.pending;
  const Icon = config.icon;

  return (
    <Badge variant={config.variant} className={className}>
      <Icon className={`h-3 w-3 mr-1 ${config.color}`} />
      {config.label}
    </Badge>
  );
}
