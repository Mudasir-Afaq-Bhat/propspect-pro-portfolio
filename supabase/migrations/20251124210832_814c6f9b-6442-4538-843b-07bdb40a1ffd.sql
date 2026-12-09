-- Create property-images storage bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('property-images', 'property-images', false)
ON CONFLICT (id) DO NOTHING;

-- Create storage policies for property-images bucket
CREATE POLICY "Users can upload their org's property images"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'property-images' 
  AND auth.uid() IN (
    SELECT user_id FROM public.user_roles
    WHERE user_id = auth.uid()
  )
);

CREATE POLICY "Users can view their org's property images"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'property-images'
  AND auth.uid() IN (
    SELECT user_id FROM public.user_roles
    WHERE user_id = auth.uid()
  )
);

CREATE POLICY "Users can delete their org's property images"
ON storage.objects
FOR DELETE
USING (
  bucket_id = 'property-images'
  AND auth.uid() IN (
    SELECT user_id FROM public.user_roles
    WHERE user_id = auth.uid()
  )
);