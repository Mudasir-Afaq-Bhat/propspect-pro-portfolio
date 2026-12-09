import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CheckCircle2, Clock, AlertCircle, Loader2, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";

interface AIProcessingStatusProps {
  reportId: string;
  onCompleted?: () => void;
  canDeleteJobs?: boolean;
  onJobsChange?: (jobs: any[]) => void;
}

export function AIProcessingStatus({ reportId, onCompleted, canDeleteJobs = true, onJobsChange }: AIProcessingStatusProps) {
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    loadJobs();

    const channel = supabase
      .channel(`ai_jobs_${reportId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'ai_processing_jobs',
          filter: `report_id=eq.${reportId}`
        },
        (payload) => {
          console.log('Job updated:', payload);
          loadJobs();

          if (payload.new && typeof payload.new === 'object' && 'status' in payload.new && payload.new.status === 'completed') {
            toast({
              title: "AI Processing Complete",
              description: "Items have been added to your report.",
            });
            onCompleted?.();
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [reportId]);

  // Polling fallback while a job is active, in case realtime drops
  useEffect(() => {
    const hasActive = jobs.some(j => ['pending', 'processing'].includes(j.status));
    if (!hasActive) return;
    const prevActiveIds = new Set(jobs.filter(j => ['pending', 'processing'].includes(j.status)).map(j => j.id));
    const interval = setInterval(async () => {
      const { data } = await supabase
        .from('ai_processing_jobs')
        .select('*')
        .eq('report_id', reportId)
        .order('created_at', { ascending: false });
      if (data) {
        const justCompleted = data.some(j => prevActiveIds.has(j.id) && j.status === 'completed');
        setJobs(data);
        if (justCompleted) {
          toast({
            title: "AI Processing Complete",
            description: "Items have been added to your report.",
          });
          onCompleted?.();
        }
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [jobs, reportId, onCompleted, toast]);

  const loadJobs = async () => {
    const { data, error } = await supabase
      .from('ai_processing_jobs')
      .select('*')
      .eq('report_id', reportId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Failed to load jobs:', error);
    } else {
      setJobs(data || []);
      onJobsChange?.(data || []);
    }
    setLoading(false);
  };

  const deleteJob = async (jobId: string) => {
    const { error } = await supabase
      .from('ai_processing_jobs')
      .delete()
      .eq('id', jobId);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to delete job",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Job Deleted",
        description: "Processing job has been removed",
      });
      loadJobs();
    }
  };

  if (loading) {
    return null;
  }

  const activeJobs = jobs.filter(j => ['pending', 'processing'].includes(j.status));
  const completedJobs = jobs.filter(j => j.status === 'completed');
  const failedJobs = jobs.filter(j => j.status === 'failed');

  if (jobs.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      {activeJobs.map((job) => (
        <Alert key={job.id} className="border-primary/50 relative">
          {canDeleteJobs && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-2 right-2 h-6 w-6"
              onClick={() => deleteJob(job.id)}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
          <Loader2 className="h-4 w-4 animate-spin" />
          <AlertDescription>
            <div className="space-y-2 pr-8">
              <p className="font-medium">AI Processing in Progress</p>
              <p className="text-sm text-muted-foreground">
                Processing {job.file_count} files across {job.room_count} rooms. 
                This may take several minutes. You can navigate away - you'll be notified when complete.
              </p>
              <Progress value={job.status === 'processing' ? 50 : 25} className="mt-2" />
            </div>
          </AlertDescription>
        </Alert>
      ))}

      {completedJobs.map((job) => (
        <Card key={job.id} className="border-green-500/50 relative">
          {canDeleteJobs && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-2 right-2 h-6 w-6"
              onClick={() => deleteJob(job.id)}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-500" />
              <CardTitle className="text-base">Processing Complete</CardTitle>
            </div>
            <CardDescription>
              {job.result_json?.rooms?.length || 0} rooms processed successfully
            </CardDescription>
          </CardHeader>
        </Card>
      ))}

      {failedJobs.map((job) => (
        <Alert key={job.id} variant="destructive" className="relative">
          {canDeleteJobs && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-2 right-2 h-6 w-6"
              onClick={() => deleteJob(job.id)}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="pr-8">
            <p className="font-medium">Processing Failed</p>
            <p className="text-sm">{job.error_message || 'An error occurred during processing'}</p>
          </AlertDescription>
        </Alert>
      ))}
    </div>
  );
}
