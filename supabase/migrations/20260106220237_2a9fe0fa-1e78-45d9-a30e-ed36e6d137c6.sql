-- Create clerk_locations table for saved start/end points
CREATE TABLE public.clerk_locations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL, -- e.g., "Home", "Office"
  address TEXT,
  latitude NUMERIC NOT NULL,
  longitude NUMERIC NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Add columns to clerk_settings for selected start/end locations
ALTER TABLE public.clerk_settings 
ADD COLUMN start_location_id UUID REFERENCES public.clerk_locations(id) ON DELETE SET NULL,
ADD COLUMN end_location_id UUID REFERENCES public.clerk_locations(id) ON DELETE SET NULL;

-- Enable RLS
ALTER TABLE public.clerk_locations ENABLE ROW LEVEL SECURITY;

-- Users can view locations in their org
CREATE POLICY "Users can view clerk_locations in their org"
ON public.clerk_locations
FOR SELECT
USING (org_id = get_user_org_id(auth.uid()));

-- Users can manage their own locations
CREATE POLICY "Users can manage their own clerk_locations"
ON public.clerk_locations
FOR ALL
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());