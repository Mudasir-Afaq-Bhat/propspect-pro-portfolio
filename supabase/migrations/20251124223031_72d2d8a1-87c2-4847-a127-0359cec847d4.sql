-- Fix search_path for validate_workflow_transition function
CREATE OR REPLACE FUNCTION public.validate_workflow_transition()
RETURNS TRIGGER 
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Allow any transition for now, but log it
  -- Can add stricter rules later (e.g., pending -> assigned -> in_progress -> review -> completed)
  RETURN NEW;
END;
$$;