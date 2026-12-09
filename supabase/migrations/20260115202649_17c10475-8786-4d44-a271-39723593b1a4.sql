-- Fix schedule-related tables (route_days, schedule_events, clerk_settings, clerk_locations)

-- ROUTE_DAYS table
DROP POLICY IF EXISTS "Org access" ON public.route_days;
DROP POLICY IF EXISTS "Users can view route days in their org" ON public.route_days;
CREATE POLICY "Users can view route days in their org"
ON public.route_days
AS PERMISSIVE
FOR SELECT
USING (org_id = public.get_user_org_id(auth.uid()));

DROP POLICY IF EXISTS "Managers can manage route days" ON public.route_days;
CREATE POLICY "Managers can manage route days"
ON public.route_days
AS PERMISSIVE
FOR ALL
USING (org_id = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

-- SCHEDULE_EVENTS table
DROP POLICY IF EXISTS "Org access" ON public.schedule_events;
DROP POLICY IF EXISTS "Users can view schedule events in their org" ON public.schedule_events;
CREATE POLICY "Users can view schedule events in their org"
ON public.schedule_events
AS PERMISSIVE
FOR SELECT
USING (org_id = public.get_user_org_id(auth.uid()));

DROP POLICY IF EXISTS "Managers can manage schedule events" ON public.schedule_events;
CREATE POLICY "Managers can manage schedule events"
ON public.schedule_events
AS PERMISSIVE
FOR ALL
USING (org_id = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

-- CLERK_SETTINGS table
DROP POLICY IF EXISTS "Org access" ON public.clerk_settings;
DROP POLICY IF EXISTS "Users can view their own settings" ON public.clerk_settings;
DROP POLICY IF EXISTS "Users can view clerk settings in their org" ON public.clerk_settings;
CREATE POLICY "Users can view clerk settings in their org"
ON public.clerk_settings
AS PERMISSIVE
FOR SELECT
USING (org_id = public.get_user_org_id(auth.uid()));

DROP POLICY IF EXISTS "Users can manage their own clerk settings" ON public.clerk_settings;
CREATE POLICY "Users can manage their own clerk settings"
ON public.clerk_settings
AS PERMISSIVE
FOR ALL
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Managers can manage clerk settings" ON public.clerk_settings;
CREATE POLICY "Managers can manage clerk settings"
ON public.clerk_settings
AS PERMISSIVE
FOR ALL
USING (org_id = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

-- CLERK_LOCATIONS table
DROP POLICY IF EXISTS "Org access" ON public.clerk_locations;
DROP POLICY IF EXISTS "Users can view clerk locations in their org" ON public.clerk_locations;
CREATE POLICY "Users can view clerk locations in their org"
ON public.clerk_locations
AS PERMISSIVE
FOR SELECT
USING (org_id = public.get_user_org_id(auth.uid()));

DROP POLICY IF EXISTS "Users can manage their own locations" ON public.clerk_locations;
CREATE POLICY "Users can manage their own locations"
ON public.clerk_locations
AS PERMISSIVE
FOR ALL
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Managers can manage clerk locations" ON public.clerk_locations;
CREATE POLICY "Managers can manage clerk locations"
ON public.clerk_locations
AS PERMISSIVE
FOR ALL
USING (org_id = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));