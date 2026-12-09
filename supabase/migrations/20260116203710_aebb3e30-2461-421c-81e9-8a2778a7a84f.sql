-- Add policy for tenants to view awaiting_signature reports for their properties
CREATE POLICY "Tenants can view awaiting signature reports for their properties"
ON public.reports
FOR SELECT
USING (
  status = 'awaiting_signature'::report_status 
  AND has_tenant_access(auth.uid(), property_id)
);