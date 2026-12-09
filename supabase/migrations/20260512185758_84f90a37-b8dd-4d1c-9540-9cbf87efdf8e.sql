
-- Add created_by to properties to track which user added each property
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS created_by uuid;

-- Backfill existing rows: leave as NULL (admins see all anyway)

-- Trigger to auto-set created_by on insert
CREATE OR REPLACE FUNCTION public.set_property_created_by()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.created_by IS NULL THEN
    NEW.created_by := auth.uid();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_property_created_by ON public.properties;
CREATE TRIGGER trg_set_property_created_by
BEFORE INSERT ON public.properties
FOR EACH ROW
EXECUTE FUNCTION public.set_property_created_by();

-- Restrict agents: only see properties they created
DROP POLICY IF EXISTS "Users can view properties in their org" ON public.properties;
CREATE POLICY "Users can view properties in their org"
ON public.properties
FOR SELECT
USING (
  org_id = get_user_org_id(auth.uid())
  AND (
    NOT is_agent(auth.uid())
    OR created_by = auth.uid()
    OR has_elevated_role(auth.uid())
  )
);

-- Restrict agents: only update properties they created
DROP POLICY IF EXISTS "Agents can update properties in their org" ON public.properties;
CREATE POLICY "Agents can update properties in their org"
ON public.properties
FOR UPDATE
USING (
  org_id = get_user_org_id(auth.uid())
  AND is_agent(auth.uid())
  AND created_by = auth.uid()
)
WITH CHECK (
  org_id = get_user_org_id(auth.uid())
  AND is_agent(auth.uid())
  AND created_by = auth.uid()
);

-- Restrict agents: only see reports they created
DROP POLICY IF EXISTS "Agents can view their own bookings" ON public.reports;
CREATE POLICY "Agents can view their own bookings"
ON public.reports
FOR SELECT
USING (
  org_id = get_user_org_id(auth.uid())
  AND is_agent(auth.uid())
  AND created_by = auth.uid()
);
