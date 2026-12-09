-- Fix remaining policies with nested profile subqueries through reports

-- Helper function to get org_id from report
CREATE OR REPLACE FUNCTION public.get_report_org_id(_report_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT org_id FROM public.reports WHERE id = _report_id LIMIT 1
$$;

-- Helper function to get org_id from report_section
CREATE OR REPLACE FUNCTION public.get_section_org_id(_section_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.org_id FROM public.reports r
  JOIN public.report_sections s ON s.report_id = r.id
  WHERE s.id = _section_id
  LIMIT 1
$$;

-- MEDIA table
DROP POLICY IF EXISTS "Org access" ON public.media;
CREATE POLICY "Org access"
ON public.media
AS PERMISSIVE
FOR ALL
USING (public.get_report_org_id(report_id) = public.get_user_org_id(auth.uid()));

-- ISSUES table
DROP POLICY IF EXISTS "Org access" ON public.issues;
CREATE POLICY "Org access"
ON public.issues
AS PERMISSIVE
FOR ALL
USING (public.get_report_org_id(report_id) = public.get_user_org_id(auth.uid()));

-- KEYS table
DROP POLICY IF EXISTS "Org access" ON public.keys;
CREATE POLICY "Org access"
ON public.keys
AS PERMISSIVE
FOR ALL
USING (public.get_report_org_id(report_id) = public.get_user_org_id(auth.uid()));

-- METERS table
DROP POLICY IF EXISTS "Org access" ON public.meters;
CREATE POLICY "Org access"
ON public.meters
AS PERMISSIVE
FOR ALL
USING (public.get_report_org_id(report_id) = public.get_user_org_id(auth.uid()));

-- SIGNATURES table
DROP POLICY IF EXISTS "Org access" ON public.signatures;
CREATE POLICY "Org access"
ON public.signatures
AS PERMISSIVE
FOR ALL
USING (public.get_report_org_id(report_id) = public.get_user_org_id(auth.uid()));

-- CONDITION_SUMMARIES table
DROP POLICY IF EXISTS "Org access" ON public.condition_summaries;
CREATE POLICY "Org access"
ON public.condition_summaries
AS PERMISSIVE
FOR ALL
USING (public.get_report_org_id(report_id) = public.get_user_org_id(auth.uid()));

-- REPORT_CHECKLISTS table
DROP POLICY IF EXISTS "Org access" ON public.report_checklists;
CREATE POLICY "Org access"
ON public.report_checklists
AS PERMISSIVE
FOR ALL
USING (public.get_report_org_id(report_id) = public.get_user_org_id(auth.uid()));

-- REPORT_SECTIONS table
DROP POLICY IF EXISTS "Org access" ON public.report_sections;
CREATE POLICY "Org access"
ON public.report_sections
AS PERMISSIVE
FOR ALL
USING (public.get_report_org_id(report_id) = public.get_user_org_id(auth.uid()));

-- REPORT_ITEMS table (goes through report_sections)
DROP POLICY IF EXISTS "Org access" ON public.report_items;
CREATE POLICY "Org access"
ON public.report_items
AS PERMISSIVE
FOR ALL
USING (public.get_section_org_id(section_id) = public.get_user_org_id(auth.uid()));

-- Helper for meter_readings (goes through report_checklists -> reports)
CREATE OR REPLACE FUNCTION public.get_checklist_org_id(_checklist_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.org_id FROM public.reports r
  JOIN public.report_checklists c ON c.report_id = r.id
  WHERE c.id = _checklist_id
  LIMIT 1
$$;

-- METER_READINGS table
DROP POLICY IF EXISTS "Org access to meter readings" ON public.meter_readings;
CREATE POLICY "Org access to meter readings"
ON public.meter_readings
AS PERMISSIVE
FOR ALL
USING (public.get_checklist_org_id(checklist_id) = public.get_user_org_id(auth.uid()));