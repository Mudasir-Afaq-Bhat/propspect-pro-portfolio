-- Create clerk_settings table for storing clerk-specific scheduling preferences
CREATE TABLE IF NOT EXISTS public.clerk_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  default_start_lat numeric,
  default_start_lng numeric,
  max_visits_per_day integer NOT NULL DEFAULT 8,
  max_drive_minutes_per_day integer NOT NULL DEFAULT 240,
  working_hours jsonb NOT NULL DEFAULT '{"mon":{"start":"09:00","end":"17:00"},"tue":{"start":"09:00","end":"17:00"},"wed":{"start":"09:00","end":"17:00"},"thu":{"start":"09:00","end":"17:00"},"fri":{"start":"09:00","end":"17:00"}}'::jsonb,
  preferred_transport_mode text NOT NULL DEFAULT 'DRIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_clerk_settings_user_id ON public.clerk_settings(user_id);
CREATE INDEX IF NOT EXISTS idx_clerk_settings_org_id ON public.clerk_settings(org_id);

-- Enable RLS
ALTER TABLE public.clerk_settings ENABLE ROW LEVEL SECURITY;

-- RLS policies for clerk_settings
CREATE POLICY "Users can view clerk_settings in their org"
ON public.clerk_settings FOR SELECT
USING (org_id = get_user_org_id(auth.uid()));

CREATE POLICY "Users can update their own clerk_settings"
ON public.clerk_settings FOR UPDATE
USING (user_id = auth.uid());

CREATE POLICY "Managers and owners can manage clerk_settings"
ON public.clerk_settings FOR ALL
USING (org_id IN (
  SELECT p.org_id FROM profiles p
  WHERE p.id = auth.uid() AND has_elevated_role(auth.uid())
));

-- Add trigger for updated_at
CREATE TRIGGER update_clerk_settings_updated_at
BEFORE UPDATE ON public.clerk_settings
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Add transport_mode and route_polyline to schedule_events
ALTER TABLE public.schedule_events
ADD COLUMN IF NOT EXISTS transport_mode text DEFAULT 'DRIVE',
ADD COLUMN IF NOT EXISTS route_polyline text;