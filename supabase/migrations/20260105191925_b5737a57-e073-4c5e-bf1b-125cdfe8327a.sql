-- Create route_days table for storing daily route information per clerk
CREATE TABLE public.route_days (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  clerk_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  route_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'confirmed')),
  total_drive_minutes INTEGER DEFAULT 0,
  total_service_minutes INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(clerk_id, route_date)
);

-- Create schedule_events table for individual scheduled visits
CREATE TABLE public.schedule_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  route_day_id UUID NOT NULL REFERENCES public.route_days(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  start_time TIMESTAMP WITH TIME ZONE NOT NULL,
  end_time TIMESTAMP WITH TIME ZONE NOT NULL,
  sequence_index INTEGER NOT NULL DEFAULT 0,
  drive_minutes_from_previous INTEGER DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'confirmed')),
  report_id UUID REFERENCES public.reports(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.route_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedule_events ENABLE ROW LEVEL SECURITY;

-- RLS policies for route_days
CREATE POLICY "Users can view route_days in their org"
  ON public.route_days FOR SELECT
  USING (org_id = public.get_user_org_id(auth.uid()));

CREATE POLICY "Users can insert route_days in their org"
  ON public.route_days FOR INSERT
  WITH CHECK (org_id = public.get_user_org_id(auth.uid()));

CREATE POLICY "Users can update route_days in their org"
  ON public.route_days FOR UPDATE
  USING (org_id = public.get_user_org_id(auth.uid()));

CREATE POLICY "Users can delete route_days in their org"
  ON public.route_days FOR DELETE
  USING (org_id = public.get_user_org_id(auth.uid()));

-- RLS policies for schedule_events (via route_days org)
CREATE POLICY "Users can view schedule_events in their org"
  ON public.schedule_events FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.route_days rd 
    WHERE rd.id = route_day_id 
    AND rd.org_id = public.get_user_org_id(auth.uid())
  ));

CREATE POLICY "Users can insert schedule_events in their org"
  ON public.schedule_events FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.route_days rd 
    WHERE rd.id = route_day_id 
    AND rd.org_id = public.get_user_org_id(auth.uid())
  ));

CREATE POLICY "Users can update schedule_events in their org"
  ON public.schedule_events FOR UPDATE
  USING (EXISTS (
    SELECT 1 FROM public.route_days rd 
    WHERE rd.id = route_day_id 
    AND rd.org_id = public.get_user_org_id(auth.uid())
  ));

CREATE POLICY "Users can delete schedule_events in their org"
  ON public.schedule_events FOR DELETE
  USING (EXISTS (
    SELECT 1 FROM public.route_days rd 
    WHERE rd.id = route_day_id 
    AND rd.org_id = public.get_user_org_id(auth.uid())
  ));

-- Add indexes for performance
CREATE INDEX idx_route_days_org_date ON public.route_days(org_id, route_date);
CREATE INDEX idx_route_days_clerk_date ON public.route_days(clerk_id, route_date);
CREATE INDEX idx_schedule_events_route_day ON public.schedule_events(route_day_id);
CREATE INDEX idx_schedule_events_property ON public.schedule_events(property_id);

-- Add trigger for updated_at on route_days
CREATE TRIGGER update_route_days_updated_at
  BEFORE UPDATE ON public.route_days
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();