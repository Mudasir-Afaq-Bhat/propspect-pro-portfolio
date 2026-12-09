import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';

type WorkflowState = 'requested' | 'pending' | 'assigned' | 'in_progress' | 'review' | 'completed' | 'cancelled';

interface WorkflowStateSelectorProps {
  value: WorkflowState;
  onChange: (value: WorkflowState) => void;
  disabled?: boolean;
  label?: string;
}

const workflowStates: { value: WorkflowState; label: string; description: string }[] = [
  { value: 'pending', label: 'Pending', description: 'Awaiting assignment' },
  { value: 'assigned', label: 'Assigned', description: 'Assigned to inspector' },
  { value: 'in_progress', label: 'In Progress', description: 'Inspection underway' },
  { value: 'review', label: 'In Review', description: 'Under review' },
  { value: 'completed', label: 'Completed', description: 'Inspection completed' },
  { value: 'cancelled', label: 'Cancelled', description: 'Inspection cancelled' }
];

export function WorkflowStateSelector({ value, onChange, disabled, label = 'Workflow State' }: WorkflowStateSelectorProps) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger>
          <SelectValue placeholder="Select workflow state" />
        </SelectTrigger>
        <SelectContent>
          {workflowStates.map((state) => (
            <SelectItem key={state.value} value={state.value}>
              <div className="flex flex-col">
                <span className="font-medium">{state.label}</span>
                <span className="text-xs text-muted-foreground">{state.description}</span>
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
