ALTER TABLE public.report_items
  ADD COLUMN IF NOT EXISTS change_status text,
  ADD COLUMN IF NOT EXISTS change_statement text;

ALTER TABLE public.report_items
  DROP CONSTRAINT IF EXISTS report_items_change_status_check;

ALTER TABLE public.report_items
  ADD CONSTRAINT report_items_change_status_check
  CHECK (change_status IS NULL OR change_status IN ('unchanged','changed'));