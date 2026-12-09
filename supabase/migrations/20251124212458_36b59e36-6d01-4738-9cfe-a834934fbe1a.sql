-- Update property-images bucket to be public
UPDATE storage.buckets 
SET public = true 
WHERE id = 'property-images';

-- Drop existing bad RLS policies for property-images
DROP POLICY IF EXISTS "Users can upload their org's property images" ON storage.objects;
DROP POLICY IF EXISTS "Users can view their org's property images" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their org's property images" ON storage.objects;

-- Create proper RLS policies that check organization ownership through reports
CREATE POLICY "Users can upload property images for their org's reports"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'property-images' 
  AND (storage.foldername(name))[1] IN (
    SELECT r.id::text
    FROM reports r
    WHERE r.org_id = get_user_org_id(auth.uid())
  )
);

CREATE POLICY "Users can view property images for their org's reports"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'property-images'
  AND (storage.foldername(name))[1] IN (
    SELECT r.id::text
    FROM reports r
    WHERE r.org_id = get_user_org_id(auth.uid())
  )
);

CREATE POLICY "Users can delete property images for their org's reports"
ON storage.objects
FOR DELETE
USING (
  bucket_id = 'property-images'
  AND (storage.foldername(name))[1] IN (
    SELECT r.id::text
    FROM reports r
    WHERE r.org_id = get_user_org_id(auth.uid())
  )
);

-- Add room_name column to media table for proper filtering by room
ALTER TABLE media ADD COLUMN IF NOT EXISTS room_name text;