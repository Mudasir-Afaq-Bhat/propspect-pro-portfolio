-- Add missing columns to properties table
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS estimated_service_minutes INTEGER DEFAULT 60;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS time_window_start TIME;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS time_window_end TIME;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS due_date DATE;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS priority INTEGER DEFAULT 0;

-- Create missing indexes
CREATE INDEX IF NOT EXISTS idx_properties_due_date ON public.properties(due_date);