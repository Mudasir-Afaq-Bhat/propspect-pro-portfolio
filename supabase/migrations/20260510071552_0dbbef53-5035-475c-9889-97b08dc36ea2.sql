ALTER PUBLICATION supabase_realtime ADD TABLE public.ai_processing_jobs;
ALTER TABLE public.ai_processing_jobs REPLICA IDENTITY FULL;