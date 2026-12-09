-- Fix tenant_properties RLS policies - make them PERMISSIVE and add proper WITH CHECK

DROP POLICY IF EXISTS "Managers can manage tenant property links" ON public.tenant_properties;
DROP POLICY IF EXISTS "Tenants can view their own property links" ON public.tenant_properties;

-- Managers can manage all tenant property links in their org (PERMISSIVE with WITH CHECK)
CREATE POLICY "Managers can manage tenant property links"
ON public.tenant_properties
AS PERMISSIVE
FOR ALL
USING (org_id = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()))
WITH CHECK (org_id = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

-- Tenants can view their own property links
CREATE POLICY "Tenants can view their own property links"
ON public.tenant_properties
AS PERMISSIVE
FOR SELECT
USING (tenant_user_id = auth.uid());