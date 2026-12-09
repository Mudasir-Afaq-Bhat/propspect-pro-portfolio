-- Create avatars storage bucket for profile pictures
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

-- RLS policies for avatars bucket

-- Anyone can view avatar images (public profiles)
CREATE POLICY "Anyone can view avatars"
ON storage.objects FOR SELECT
USING (bucket_id = 'avatars');

-- Users can upload their own avatar (path: avatars/{user_id}/*)
CREATE POLICY "Users can upload own avatar"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'avatars' AND
  auth.uid()::text = (storage.foldername(name))[1]
);

-- Users can update their own avatar
CREATE POLICY "Users can update own avatar"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'avatars' AND
  auth.uid()::text = (storage.foldername(name))[1]
);

-- Users can delete their own avatar
CREATE POLICY "Users can delete own avatar"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'avatars' AND
  auth.uid()::text = (storage.foldername(name))[1]
);

-- Add RLS policy for tenants to view scheduled reports for their properties
-- This allows tenants to see upcoming inspections (not just finalized reports)
CREATE POLICY "Tenants can view scheduled reports for their properties"
ON reports FOR SELECT
USING (
  scheduled_at IS NOT NULL AND
  status != 'finalized' AND
  has_tenant_access(auth.uid(), property_id)
);

-- Add RLS policy for tenants to view assigned user profiles (inspectors)
-- So they can see who is coming to inspect their property
CREATE POLICY "Tenants can view inspector profiles for their scheduled reports"
ON profiles FOR SELECT
USING (
  id IN (
    SELECT r.assigned_user_id 
    FROM reports r 
    WHERE r.assigned_user_id IS NOT NULL 
    AND has_tenant_access(auth.uid(), r.property_id)
  )
);