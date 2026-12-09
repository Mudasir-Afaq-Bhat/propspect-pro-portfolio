
-- Helper: developer bypass policies on all org-scoped tables
-- Properties
CREATE POLICY "Developers full access to properties" ON public.properties FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
-- Reports
CREATE POLICY "Developers full access to reports" ON public.reports FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
-- Report sections / items
CREATE POLICY "Developers full access to report_sections" ON public.report_sections FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to report_items" ON public.report_items FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to report_checklists" ON public.report_checklists FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to condition_summaries" ON public.condition_summaries FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to issues" ON public.issues FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to media" ON public.media FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to keys" ON public.keys FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to meters" ON public.meters FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to meter_readings" ON public.meter_readings FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to signatures" ON public.signatures FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to shares" ON public.shares FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to rooms" ON public.rooms FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to property_units" ON public.property_units FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to clients" ON public.clients FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to clauses" ON public.clauses FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to invitations" ON public.invitations FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to audits" ON public.audits FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to ai_processing_jobs" ON public.ai_processing_jobs FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to clerk_locations" ON public.clerk_locations FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to clerk_settings" ON public.clerk_settings FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to route_days" ON public.route_days FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to schedule_events" ON public.schedule_events FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers full access to property_filter_segments" ON public.property_filter_segments FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers can view all profiles" ON public.profiles FOR SELECT USING (is_developer(auth.uid()));
CREATE POLICY "Developers can update all profiles" ON public.profiles FOR UPDATE USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers can delete profiles" ON public.profiles FOR DELETE USING (is_developer(auth.uid()) AND id <> auth.uid());
CREATE POLICY "Developers can delete organizations" ON public.organizations FOR DELETE USING (is_developer(auth.uid()));
CREATE POLICY "Developers can insert organizations" ON public.organizations FOR INSERT WITH CHECK (is_developer(auth.uid()));
CREATE POLICY "Developers can view all user_roles" ON public.user_roles FOR SELECT USING (is_developer(auth.uid()));
CREATE POLICY "Developers can manage all user_roles" ON public.user_roles FOR ALL USING (is_developer(auth.uid())) WITH CHECK (is_developer(auth.uid()));
