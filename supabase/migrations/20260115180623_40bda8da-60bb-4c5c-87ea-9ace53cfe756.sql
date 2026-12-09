-- Add RLS policy for tenants to insert signatures on their property reports
CREATE POLICY "Tenants can sign reports for their properties"
ON public.signatures
FOR INSERT
WITH CHECK (
  report_id IN (
    SELECT r.id FROM reports r
    WHERE r.status = 'finalized' 
    AND has_tenant_access(auth.uid(), r.property_id)
  )
);