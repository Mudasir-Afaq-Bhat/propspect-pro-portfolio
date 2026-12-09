-- Fix remaining policies with profile subqueries

-- SHARES table policies (through reports)
DROP POLICY IF EXISTS "Managers and owners can view shares" ON public.shares;
CREATE POLICY "Managers and owners can view shares"
ON public.shares
AS PERMISSIVE
FOR SELECT
USING (public.get_report_org_id(report_id) = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

DROP POLICY IF EXISTS "Managers and owners can create shares" ON public.shares;
CREATE POLICY "Managers and owners can create shares"
ON public.shares
AS PERMISSIVE
FOR INSERT
WITH CHECK (public.get_report_org_id(report_id) = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

DROP POLICY IF EXISTS "Managers and owners can update shares" ON public.shares;
CREATE POLICY "Managers and owners can update shares"
ON public.shares
AS PERMISSIVE
FOR UPDATE
USING (public.get_report_org_id(report_id) = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

DROP POLICY IF EXISTS "Managers and owners can delete shares" ON public.shares;
CREATE POLICY "Managers and owners can delete shares"
ON public.shares
AS PERMISSIVE
FOR DELETE
USING (public.get_report_org_id(report_id) = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

-- INVITATIONS table
DROP POLICY IF EXISTS "Org access" ON public.invitations;
DROP POLICY IF EXISTS "Owners and managers can view invitations" ON public.invitations;
DROP POLICY IF EXISTS "Owners and managers can create invitations" ON public.invitations;
DROP POLICY IF EXISTS "Owners and managers can delete invitations" ON public.invitations;

CREATE POLICY "Owners and managers can view invitations"
ON public.invitations
AS PERMISSIVE
FOR SELECT
USING (org_id = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

CREATE POLICY "Owners and managers can create invitations"
ON public.invitations
AS PERMISSIVE
FOR INSERT
WITH CHECK (org_id = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

CREATE POLICY "Owners and managers can delete invitations"
ON public.invitations
AS PERMISSIVE
FOR DELETE
USING (org_id = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

-- CLIENTS table
DROP POLICY IF EXISTS "Org access" ON public.clients;
DROP POLICY IF EXISTS "Users can view clients in their org" ON public.clients;
CREATE POLICY "Users can view clients in their org"
ON public.clients
AS PERMISSIVE
FOR SELECT
USING (org_id = public.get_user_org_id(auth.uid()));

DROP POLICY IF EXISTS "Managers can manage clients" ON public.clients;
CREATE POLICY "Managers can manage clients"
ON public.clients
AS PERMISSIVE
FOR ALL
USING (org_id = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

-- ROOMS table
DROP POLICY IF EXISTS "Org access" ON public.rooms;
DROP POLICY IF EXISTS "Users can view rooms in their org" ON public.rooms;
CREATE POLICY "Users can view rooms in their org"
ON public.rooms
AS PERMISSIVE
FOR SELECT
USING (public.get_property_org_id(property_id) = public.get_user_org_id(auth.uid()));

DROP POLICY IF EXISTS "Managers can manage rooms" ON public.rooms;
CREATE POLICY "Managers can manage rooms"
ON public.rooms
AS PERMISSIVE
FOR ALL
USING (public.get_property_org_id(property_id) = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

-- PROPERTIES - managers can manage
DROP POLICY IF EXISTS "Managers can manage properties" ON public.properties;
CREATE POLICY "Managers can manage properties"
ON public.properties
AS PERMISSIVE
FOR ALL
USING (org_id = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

-- USER_ROLES table
DROP POLICY IF EXISTS "Users can view roles in their org" ON public.user_roles;
DROP POLICY IF EXISTS "Owners can manage roles" ON public.user_roles;

-- First need helper to get org_id for a user
CREATE POLICY "Users can view roles in their org"
ON public.user_roles
AS PERMISSIVE
FOR SELECT
USING (public.get_user_org_id(user_id) = public.get_user_org_id(auth.uid()));

CREATE POLICY "Owners can manage roles"
ON public.user_roles
AS PERMISSIVE
FOR ALL
USING (public.get_user_org_id(user_id) = public.get_user_org_id(auth.uid()) AND public.has_role(auth.uid(), 'owner'::app_role));