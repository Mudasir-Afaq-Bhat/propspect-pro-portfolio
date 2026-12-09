-- Fix 1: Replace overly permissive AI Jobs UPDATE policy with org-scoped policy
DROP POLICY IF EXISTS "System can update processing jobs" ON ai_processing_jobs;

CREATE POLICY "Org members can update their processing jobs" 
  ON ai_processing_jobs
  FOR UPDATE 
  USING (
    org_id IN (
      SELECT org_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Fix 2: Replace cross-org tenant documents storage policy with org-scoped policy
DROP POLICY IF EXISTS "Managers can view tenant documents" ON storage.objects;

CREATE POLICY "Managers can view their org tenant documents"
  ON storage.objects 
  FOR SELECT 
  USING (
    bucket_id = 'tenant-documents' AND
    has_elevated_role(auth.uid()) AND
    (storage.foldername(name))[1]::uuid IN (
      SELECT tenant_user_id 
      FROM tenant_properties 
      WHERE org_id = get_user_org_id(auth.uid())
    )
  );