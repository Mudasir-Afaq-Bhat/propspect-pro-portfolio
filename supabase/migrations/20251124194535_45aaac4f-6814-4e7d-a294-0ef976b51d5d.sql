-- Create templates storage bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('templates', 'templates', true);

-- Allow authenticated users with elevated roles to upload templates
CREATE POLICY "Users with elevated roles can upload templates"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'templates' AND
  EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid()
    AND role IN ('owner', 'manager')
  )
);

-- Allow authenticated users with elevated roles to update templates
CREATE POLICY "Users with elevated roles can update templates"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'templates' AND
  EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid()
    AND role IN ('owner', 'manager')
  )
);

-- Allow everyone to view templates (public bucket)
CREATE POLICY "Anyone can view templates"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'templates');