-- Fix remaining policies that still use SELECT FROM profiles subqueries

-- REPORTS - owner delete policy
DROP POLICY IF EXISTS "Owners can delete reports in their org" ON public.reports;
CREATE POLICY "Owners can delete reports in their org"
ON public.reports
AS PERMISSIVE
FOR DELETE
USING (org_id = public.get_user_org_id(auth.uid()) AND public.has_role(auth.uid(), 'owner'::app_role));

-- ORGANIZATIONS - owner update policy
DROP POLICY IF EXISTS "Owners can update org" ON public.organizations;
CREATE POLICY "Owners can update org"
ON public.organizations
AS PERMISSIVE
FOR UPDATE
USING (id = public.get_user_org_id(auth.uid()) AND public.has_role(auth.uid(), 'owner'::app_role));

-- TEMPLATES - managers/owners ALL policy
DROP POLICY IF EXISTS "Owners and managers can manage templates" ON public.templates;
CREATE POLICY "Owners and managers can manage templates"
ON public.templates
AS PERMISSIVE
FOR ALL
USING (org_id = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

-- CLAUSES - managers/owners ALL policy
DROP POLICY IF EXISTS "Owners and managers can manage clauses" ON public.clauses;
CREATE POLICY "Owners and managers can manage clauses"
ON public.clauses
AS PERMISSIVE
FOR ALL
USING (org_id = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

-- TENANT_PROPERTIES - managers ALL policy
DROP POLICY IF EXISTS "Managers can manage tenant property links" ON public.tenant_properties;
CREATE POLICY "Managers can manage tenant property links"
ON public.tenant_properties
AS PERMISSIVE
FOR ALL
USING (org_id = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

-- TENANT_DOCUMENTS - managers ALL policy
DROP POLICY IF EXISTS "Managers can manage tenant documents" ON public.tenant_documents;
CREATE POLICY "Managers can manage tenant documents"
ON public.tenant_documents
AS PERMISSIVE
FOR ALL
USING (org_id = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

-- PROPERTY_UNITS - Managers and owners ALL policy
DROP POLICY IF EXISTS "Managers and owners can manage units" ON public.property_units;
-- Need to check via property -> org
CREATE OR REPLACE FUNCTION public.get_property_org_id(_property_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT org_id FROM public.properties WHERE id = _property_id LIMIT 1
$$;

CREATE POLICY "Managers and owners can manage units"
ON public.property_units
AS PERMISSIVE
FOR ALL
USING (public.get_property_org_id(property_id) = public.get_user_org_id(auth.uid()) AND public.has_elevated_role(auth.uid()));

-- PROPERTY_UNITS - Users can view units in their org
DROP POLICY IF EXISTS "Users can view units in their org properties" ON public.property_units;
CREATE POLICY "Users can view units in their org properties"
ON public.property_units
AS PERMISSIVE
FOR SELECT
USING (public.get_property_org_id(property_id) = public.get_user_org_id(auth.uid()));