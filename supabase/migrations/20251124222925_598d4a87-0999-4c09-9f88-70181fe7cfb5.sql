-- Add workflow state enum
CREATE TYPE public.workflow_state AS ENUM (
  'pending',
  'assigned', 
  'in_progress',
  'review',
  'completed',
  'cancelled'
);

-- Add workflow_state column to reports
ALTER TABLE public.reports 
ADD COLUMN workflow_state public.workflow_state DEFAULT 'pending';

-- Add reference field to reports
ALTER TABLE public.reports
ADD COLUMN reference text;

-- Migrate existing data: map old status to workflow states
UPDATE public.reports
SET workflow_state = CASE
  WHEN status = 'draft' THEN 'pending'::workflow_state
  WHEN status = 'awaiting_signature' THEN 'review'::workflow_state
  WHEN status = 'finalized' THEN 'completed'::workflow_state
  ELSE 'pending'::workflow_state
END;

-- Create index for better query performance
CREATE INDEX idx_reports_workflow_state ON public.reports(workflow_state);
CREATE INDEX idx_reports_reference ON public.reports(reference) WHERE reference IS NOT NULL;

-- Create function to validate workflow state transitions
CREATE OR REPLACE FUNCTION public.validate_workflow_transition()
RETURNS TRIGGER AS $$
BEGIN
  -- Allow any transition for now, but log it
  -- Can add stricter rules later (e.g., pending -> assigned -> in_progress -> review -> completed)
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for workflow transitions
CREATE TRIGGER validate_workflow_state_change
  BEFORE UPDATE OF workflow_state ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION validate_workflow_transition();

-- Add comment for documentation
COMMENT ON COLUMN public.reports.workflow_state IS 'Current workflow state of the inspection/report';
COMMENT ON COLUMN public.reports.reference IS 'Custom reference number for the inspection';