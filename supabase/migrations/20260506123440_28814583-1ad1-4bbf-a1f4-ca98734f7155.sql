
CREATE POLICY "Agents can insert properties in their org"
ON public.properties
FOR INSERT
WITH CHECK (
  org_id = get_user_org_id(auth.uid())
  AND is_agent(auth.uid())
);

CREATE POLICY "Agents can update properties in their org"
ON public.properties
FOR UPDATE
USING (
  org_id = get_user_org_id(auth.uid())
  AND is_agent(auth.uid())
)
WITH CHECK (
  org_id = get_user_org_id(auth.uid())
  AND is_agent(auth.uid())
);
