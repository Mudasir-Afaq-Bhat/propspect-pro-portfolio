-- Align scheduling tables with optimize/apply functions

-- route_days: add total_stops
ALTER TABLE public.route_days
ADD COLUMN IF NOT EXISTS total_stops integer NOT NULL DEFAULT 0;

-- schedule_events: add org_id, clerk_id, service_minutes
ALTER TABLE public.schedule_events
ADD COLUMN IF NOT EXISTS org_id uuid,
ADD COLUMN IF NOT EXISTS clerk_id uuid,
ADD COLUMN IF NOT EXISTS service_minutes integer NOT NULL DEFAULT 0;

-- Backfill org_id/clerk_id from route_day
UPDATE public.schedule_events se
SET org_id = rd.org_id,
    clerk_id = rd.clerk_id
FROM public.route_days rd
WHERE rd.id = se.route_day_id
  AND (se.org_id IS NULL OR se.clerk_id IS NULL);

-- Ensure not-null after backfill
ALTER TABLE public.schedule_events
ALTER COLUMN org_id SET NOT NULL,
ALTER COLUMN clerk_id SET NOT NULL;

-- Add FK constraints (idempotent via exception blocks)
DO $$
BEGIN
  ALTER TABLE public.schedule_events
    ADD CONSTRAINT schedule_events_org_id_fkey
    FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE public.schedule_events
    ADD CONSTRAINT schedule_events_clerk_id_fkey
    FOREIGN KEY (clerk_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Helpful indexes
CREATE INDEX IF NOT EXISTS idx_schedule_events_org_id ON public.schedule_events(org_id);
CREATE INDEX IF NOT EXISTS idx_schedule_events_clerk_id ON public.schedule_events(clerk_id);
CREATE INDEX IF NOT EXISTS idx_schedule_events_status ON public.schedule_events(status);

-- route_days index for status
CREATE INDEX IF NOT EXISTS idx_route_days_status ON public.route_days(status);
