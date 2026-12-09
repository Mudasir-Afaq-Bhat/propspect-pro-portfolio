CREATE OR REPLACE FUNCTION public.has_assigned_report(_user_id uuid, _property_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.reports
    WHERE property_id = _property_id
      AND assigned_user_id = _user_id
  )
$$;

DROP POLICY IF EXISTS "Field users only see properties with assigned reports" ON public.properties;

CREATE POLICY "Field users only see properties with assigned reports"
ON public.properties AS RESTRICTIVE FOR SELECT
USING (
  NOT public.is_field_user(auth.uid())
  OR public.has_assigned_report(auth.uid(), id)
);
