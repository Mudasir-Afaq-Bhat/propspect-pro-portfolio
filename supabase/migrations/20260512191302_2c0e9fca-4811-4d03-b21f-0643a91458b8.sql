-- Restrict clerk/inspector visibility to assigned reports/properties

-- Reports: tighten the existing org-wide read for field users.
-- The current "Users can view properties in their org" policy on properties
-- excludes agents; we mirror that for field users on reports + properties.

-- Drop current overly-permissive SELECT on reports for field users by adding restrictive
-- We need to inspect existing report SELECT policies. Add a restrictive policy that
-- forbids field users from viewing reports they are not assigned to.

CREATE POLICY "Field users only see assigned reports"
ON public.reports
AS RESTRICTIVE
FOR SELECT
USING (
  NOT public.is_field_user(auth.uid())
  OR assigned_user_id = auth.uid()
);

-- Properties: restrictive policy for field users — only properties with an
-- assigned report for this user are visible.
CREATE POLICY "Field users only see properties with assigned reports"
ON public.properties
AS RESTRICTIVE
FOR SELECT
USING (
  NOT public.is_field_user(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.reports r
    WHERE r.property_id = properties.id
      AND r.assigned_user_id = auth.uid()
  )
);
