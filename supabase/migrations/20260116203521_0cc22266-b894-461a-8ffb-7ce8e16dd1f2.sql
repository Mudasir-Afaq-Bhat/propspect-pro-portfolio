-- Drop the overly restrictive update policy
DROP POLICY IF EXISTS "Assigned users can update draft reports" ON public.reports;

-- Create a more appropriate update policy that allows org members to update reports
CREATE POLICY "Org members can update reports"
ON public.reports
FOR UPDATE
USING (org_id = get_user_org_id(auth.uid()))
WITH CHECK (org_id = get_user_org_id(auth.uid()));