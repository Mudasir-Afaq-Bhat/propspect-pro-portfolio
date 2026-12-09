
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS created_by uuid;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('owner','manager'))
$$;

CREATE OR REPLACE FUNCTION public.is_field_user(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('clerk','inspector'))
$$;

CREATE OR REPLACE FUNCTION public.is_agent(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'agent')
$$;

CREATE OR REPLACE FUNCTION public.is_customer(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'client')
$$;

DROP POLICY IF EXISTS "Agents can view their own bookings" ON public.reports;
CREATE POLICY "Agents can view their own bookings"
ON public.reports FOR SELECT
USING (
  org_id = public.get_user_org_id(auth.uid())
  AND public.is_agent(auth.uid())
);

DROP POLICY IF EXISTS "Customers can view finalized reports for their properties" ON public.reports;
CREATE POLICY "Customers can view finalized reports for their properties"
ON public.reports FOR SELECT
USING (
  status = 'finalized'
  AND EXISTS (
    SELECT 1 FROM public.properties p
    JOIN public.clients c ON c.id = p.client_id
    WHERE p.id = reports.property_id
      AND lower(c.email) = lower((SELECT email FROM public.profiles WHERE id = auth.uid()))
  )
);
