-- Add surname column to profiles table
ALTER TABLE public.profiles ADD COLUMN surname text;

-- Update existing profiles to split name if it contains a space (optional, can be null)
-- Users can update their surname manually in settings