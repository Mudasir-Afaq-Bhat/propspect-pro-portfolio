import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { WorkflowStateBadge } from '@/components/WorkflowStateBadge';
import { Skeleton } from '@/components/ui/skeleton';
import { useUserRole } from '@/hooks/useUserRole';

type WorkflowState = 'requested' | 'pending' | 'assigned' | 'in_progress' | 'review' | 'completed' | 'cancelled';
type ReportType = 'check_in' | 'check_out' | 'interim' | 'snagging';

interface MatrixData {
  [key: string]: {
    [key: string]: number;
  };
}

const reportTypeLabels: Record<ReportType, string> = {
  check_in: 'Check-In',
  check_out: 'Check-Out',
  interim: 'Interim',
  snagging: 'Snagging',
};

const workflowStates: WorkflowState[] = ['pending', 'assigned', 'in_progress', 'review', 'completed', 'cancelled'];

export function WorkflowMatrix() {
  const [matrixData, setMatrixData] = useState<MatrixData>({});
  const [loading, setLoading] = useState(true);
  const { orgId, loading: roleLoading } = useUserRole();

  const loadMatrixData = async (currentOrgId: string | null) => {
    try {
      if (!currentOrgId) {
        setMatrixData({});
        return;
      }

      const { data: reports } = await supabase
        .from('reports')
        .select('type, workflow_state')
        .eq('org_id', currentOrgId)
        .is('deleted_at', null);

      const matrix: MatrixData = {};
      reports?.forEach((report) => {
        const type = report.type;
        const state = report.workflow_state || 'pending';
        if (!matrix[type]) matrix[type] = {};
        matrix[type][state] = (matrix[type][state] || 0) + 1;
      });

      setMatrixData(matrix);
    } catch (error) {
      console.error('Error loading matrix data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (roleLoading) return;
    loadMatrixData(orgId);

    const channel = supabase
      .channel('workflow-matrix-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reports' }, () => {
        loadMatrixData(orgId);
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [orgId, roleLoading]);

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Workflow Overview</CardTitle>
          <CardDescription>Reports by type and workflow state</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Workflow Overview</CardTitle>
        <CardDescription>Reports by type and workflow state</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-4 text-sm font-semibold text-muted-foreground">Type</th>
                {workflowStates.map((state) => (
                  <th key={state} className="text-center py-3 px-2 min-w-[100px]">
                    <WorkflowStateBadge state={state} className="text-xs" />
                  </th>
                ))}
                <th className="text-center py-3 px-4 text-sm font-semibold text-muted-foreground">Total</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(reportTypeLabels).map(([type, label]) => {
                const rowData = matrixData[type] || {};
                const rowTotal = Object.values(rowData).reduce((sum, val) => sum + val, 0);
                
                return (
                  <tr key={type} className="border-b border-border hover:bg-muted/50 transition-colors">
                    <td className="py-3 px-4 font-medium">{label}</td>
                    {workflowStates.map((state) => (
                      <td key={state} className="text-center py-3 px-2">
                        <span className={`inline-block min-w-[2ch] ${rowData[state] ? 'font-semibold' : 'text-muted-foreground'}`}>
                          {rowData[state] || 0}
                        </span>
                      </td>
                    ))}
                    <td className="text-center py-3 px-4 font-bold">{rowTotal}</td>
                  </tr>
                );
              })}
              <tr className="bg-muted/30 font-semibold">
                <td className="py-3 px-4">Total</td>
                {workflowStates.map((state) => {
                  const colTotal = Object.values(matrixData).reduce(
                    (sum, typeData) => sum + (typeData[state] || 0),
                    0
                  );
                  return (
                    <td key={state} className="text-center py-3 px-2">
                      {colTotal}
                    </td>
                  );
                })}
                <td className="text-center py-3 px-4 font-bold">
                  {Object.values(matrixData).reduce(
                    (sum, typeData) => sum + Object.values(typeData).reduce((s, v) => s + v, 0),
                    0
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
