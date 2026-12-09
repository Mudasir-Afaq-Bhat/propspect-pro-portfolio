
-- Restrict 'agent' role: read-only access limited to reports whose workflow_state = 'completed'.
-- Agents retain the existing ability to create booking requests and update their own pending requests.

-- ============ reports table ============
DROP POLICY IF EXISTS "Users can view reports in their org" ON public.reports;
CREATE POLICY "Org members can view reports (non-agent)"
  ON public.reports FOR SELECT
  USING (org_id = get_user_org_id(auth.uid()) AND NOT is_agent(auth.uid()));

CREATE POLICY "Agents can view completed reports"
  ON public.reports FOR SELECT
  USING (
    org_id = get_user_org_id(auth.uid())
    AND is_agent(auth.uid())
    AND workflow_state = 'completed'::workflow_state
  );

-- ============ report_sections ============
DROP POLICY IF EXISTS "Org access" ON public.report_sections;
CREATE POLICY "Org access (non-agent)"
  ON public.report_sections FOR ALL
  USING (get_report_org_id(report_id) = get_user_org_id(auth.uid()) AND NOT is_agent(auth.uid()))
  WITH CHECK (get_report_org_id(report_id) = get_user_org_id(auth.uid()) AND NOT is_agent(auth.uid()));

CREATE POLICY "Agents can view sections of completed reports"
  ON public.report_sections FOR SELECT
  USING (
    is_agent(auth.uid())
    AND report_id IN (
      SELECT id FROM public.reports
      WHERE org_id = get_user_org_id(auth.uid())
        AND workflow_state = 'completed'::workflow_state
    )
  );

-- ============ report_items ============
DROP POLICY IF EXISTS "Org access" ON public.report_items;
CREATE POLICY "Org access (non-agent)"
  ON public.report_items FOR ALL
  USING (get_section_org_id(section_id) = get_user_org_id(auth.uid()) AND NOT is_agent(auth.uid()))
  WITH CHECK (get_section_org_id(section_id) = get_user_org_id(auth.uid()) AND NOT is_agent(auth.uid()));

CREATE POLICY "Agents can view items of completed reports"
  ON public.report_items FOR SELECT
  USING (
    is_agent(auth.uid())
    AND section_id IN (
      SELECT s.id FROM public.report_sections s
      JOIN public.reports r ON r.id = s.report_id
      WHERE r.org_id = get_user_org_id(auth.uid())
        AND r.workflow_state = 'completed'::workflow_state
    )
  );

-- ============ report_checklists ============
DROP POLICY IF EXISTS "Org access" ON public.report_checklists;
DROP POLICY IF EXISTS "Org access to checklists" ON public.report_checklists;
CREATE POLICY "Org access checklists (non-agent)"
  ON public.report_checklists FOR ALL
  USING (get_report_org_id(report_id) = get_user_org_id(auth.uid()) AND NOT is_agent(auth.uid()))
  WITH CHECK (get_report_org_id(report_id) = get_user_org_id(auth.uid()) AND NOT is_agent(auth.uid()));

CREATE POLICY "Agents can view checklists of completed reports"
  ON public.report_checklists FOR SELECT
  USING (
    is_agent(auth.uid())
    AND report_id IN (
      SELECT id FROM public.reports
      WHERE org_id = get_user_org_id(auth.uid())
        AND workflow_state = 'completed'::workflow_state
    )
  );

-- ============ condition_summaries ============
DROP POLICY IF EXISTS "Org access" ON public.condition_summaries;
DROP POLICY IF EXISTS "Org access to condition summaries" ON public.condition_summaries;
CREATE POLICY "Org access condition summaries (non-agent)"
  ON public.condition_summaries FOR ALL
  USING (get_report_org_id(report_id) = get_user_org_id(auth.uid()) AND NOT is_agent(auth.uid()))
  WITH CHECK (get_report_org_id(report_id) = get_user_org_id(auth.uid()) AND NOT is_agent(auth.uid()));

CREATE POLICY "Agents can view condition summaries of completed reports"
  ON public.condition_summaries FOR SELECT
  USING (
    is_agent(auth.uid())
    AND report_id IN (
      SELECT id FROM public.reports
      WHERE org_id = get_user_org_id(auth.uid())
        AND workflow_state = 'completed'::workflow_state
    )
  );

-- ============ media ============
DROP POLICY IF EXISTS "Org access" ON public.media;
CREATE POLICY "Org access media (non-agent)"
  ON public.media FOR ALL
  USING (get_report_org_id(report_id) = get_user_org_id(auth.uid()) AND NOT is_agent(auth.uid()))
  WITH CHECK (get_report_org_id(report_id) = get_user_org_id(auth.uid()) AND NOT is_agent(auth.uid()));

CREATE POLICY "Agents can view media of completed reports"
  ON public.media FOR SELECT
  USING (
    is_agent(auth.uid())
    AND report_id IN (
      SELECT id FROM public.reports
      WHERE org_id = get_user_org_id(auth.uid())
        AND workflow_state = 'completed'::workflow_state
    )
  );

-- ============ signatures ============
-- Block agents from inserting/updating signatures on reports; allow read on completed reports.
DROP POLICY IF EXISTS "Agents cannot manage signatures" ON public.signatures;
CREATE POLICY "Agents cannot manage signatures"
  ON public.signatures FOR ALL
  USING (NOT is_agent(auth.uid()))
  WITH CHECK (NOT is_agent(auth.uid()));
