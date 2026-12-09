-- Add 'amending' to report_status enum
ALTER TYPE public.report_status ADD VALUE IF NOT EXISTS 'amending';

-- Add amendment baseline column to report_items
ALTER TABLE public.report_items
  ADD COLUMN IF NOT EXISTS amendment_baseline_json jsonb;

-- Add last_amended_at to reports
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS last_amended_at timestamptz;