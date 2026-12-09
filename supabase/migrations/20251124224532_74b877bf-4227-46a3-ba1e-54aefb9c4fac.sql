-- Add 'clerk' role to app_role enum
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'clerk';

-- Create property_units table for sub-units (apartments, rooms, etc)
CREATE TABLE IF NOT EXISTS public.property_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  unit_number TEXT NOT NULL,
  unit_name TEXT,
  floor INTEGER,
  bedrooms INTEGER,
  bathrooms NUMERIC,
  square_feet NUMERIC,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS on property_units
ALTER TABLE public.property_units ENABLE ROW LEVEL SECURITY;

-- RLS policies for property_units
CREATE POLICY "Users can view units in their org properties"
  ON public.property_units FOR SELECT
  USING (
    property_id IN (
      SELECT id FROM public.properties
      WHERE org_id IN (
        SELECT org_id FROM public.profiles
        WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Managers and owners can manage units"
  ON public.property_units FOR ALL
  USING (
    property_id IN (
      SELECT id FROM public.properties p
      WHERE p.org_id IN (
        SELECT org_id FROM public.profiles
        WHERE id = auth.uid()
      )
    )
    AND has_elevated_role(auth.uid())
  );

-- Add updated_at trigger
CREATE TRIGGER update_property_units_updated_at
  BEFORE UPDATE ON public.property_units
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Add latitude and longitude to properties for map view
ALTER TABLE public.properties 
  ADD COLUMN IF NOT EXISTS latitude NUMERIC,
  ADD COLUMN IF NOT EXISTS longitude NUMERIC;

-- Add index for spatial queries
CREATE INDEX IF NOT EXISTS idx_properties_lat_lng 
  ON public.properties(latitude, longitude) 
  WHERE latitude IS NOT NULL AND longitude IS NOT NULL;