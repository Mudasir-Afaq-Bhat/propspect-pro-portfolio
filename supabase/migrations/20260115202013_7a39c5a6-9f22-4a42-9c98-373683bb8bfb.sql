-- Fix remaining RLS policies that directly query profiles table causing recursion
-- Replace all "(SELECT profiles.org_id FROM profiles WHERE profiles.id = auth.uid())" 
-- with the SECURITY DEFINER function get_user_org_id(auth.uid())

-- REPORTS table policies
DROP POLICY IF EXISTS "Users can view reports in their org" ON public.reports;
CREATE POLICY "Users can view reports in their org"
ON public.reports
AS PERMISSIVE
FOR SELECT
USING (org_id = public.get_user_org_id(auth.uid()));

DROP POLICY IF EXISTS "Inspectors can create reports" ON public.reports;
CREATE POLICY "Inspectors can create reports"
ON public.reports
AS PERMISSIVE
FOR INSERT
WITH CHECK (org_id = public.get_user_org_id(auth.uid()));

-- TEMPLATES table policies
DROP POLICY IF EXISTS "Users can view templates in their org" ON public.templates;
CREATE POLICY "Users can view templates in their org"
ON public.templates
AS PERMISSIVE
FOR SELECT
USING (org_id = public.get_user_org_id(auth.uid()));

-- PROPERTIES table policies
DROP POLICY IF EXISTS "Users can view properties in their org" ON public.properties;
CREATE POLICY "Users can view properties in their org"
ON public.properties
AS PERMISSIVE
FOR SELECT
USING (org_id = public.get_user_org_id(auth.uid()));

-- ORGANIZATIONS table policies
DROP POLICY IF EXISTS "Users can view their org" ON public.organizations;
CREATE POLICY "Users can view their org"
ON public.organizations
AS PERMISSIVE
FOR SELECT
USING (id = public.get_user_org_id(auth.uid()));

-- AUDITS table policy
DROP POLICY IF EXISTS "Org access" ON public.audits;
CREATE POLICY "Org access"
ON public.audits
AS PERMISSIVE
FOR ALL
USING (org_id = public.get_user_org_id(auth.uid()));

-- CLAUSES table policy
DROP POLICY IF EXISTS "Users can view clauses in their org" ON public.clauses;
CREATE POLICY "Users can view clauses in their org"
ON public.clauses
AS PERMISSIVE
FOR SELECT
USING (org_id = public.get_user_org_id(auth.uid()));

-- AI_PROCESSING_JOBS table policies
DROP POLICY IF EXISTS "Users can view their org's processing jobs" ON public.ai_processing_jobs;
CREATE POLICY "Users can view their org's processing jobs"
ON public.ai_processing_jobs
AS PERMISSIVE
FOR SELECT
USING (org_id = public.get_user_org_id(auth.uid()));

DROP POLICY IF EXISTS "Users can create processing jobs for their org" ON public.ai_processing_jobs;
CREATE POLICY "Users can create processing jobs for their org"
ON public.ai_processing_jobs
AS PERMISSIVE
FOR INSERT
WITH CHECK (org_id = public.get_user_org_id(auth.uid()));

DROP POLICY IF EXISTS "Org members can update their processing jobs" ON public.ai_processing_jobs;
CREATE POLICY "Org members can update their processing jobs"
ON public.ai_processing_jobs
AS PERMISSIVE
FOR UPDATE
USING (org_id = public.get_user_org_id(auth.uid()));

DROP POLICY IF EXISTS "Users can delete their org's processing jobs" ON public.ai_processing_jobs;
CREATE POLICY "Users can delete their org's processing jobs"
ON public.ai_processing_jobs
AS PERMISSIVE
FOR DELETE
USING (org_id = public.get_user_org_id(auth.uid()));

-- PROPERTY_FILTER_SEGMENTS table INSERT policy
DROP POLICY IF EXISTS "Users can create their own filter segments" ON public.property_filter_segments;
CREATE POLICY "Users can create their own filter segments"
ON public.property_filter_segments
AS PERMISSIVE
FOR INSERT
WITH CHECK ((user_id = auth.uid()) AND (org_id = public.get_user_org_id(auth.uid())));