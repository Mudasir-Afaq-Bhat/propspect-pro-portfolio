-- Fix infinite recursion in profiles RLS by removing cross-table RLS dependencies
-- Root cause: a profiles SELECT policy referenced public.reports, while reports policies reference public.profiles,
-- creating an RLS recursion loop. Also ensure SELECT policies are PERMISSIVE (OR), not RESTRICTIVE (AND).

-- 1) Security definer helper: can a tenant view a specific inspector profile?
CREATE OR REPLACE FUNCTION public.can_tenant_view_inspector_profile(_tenant_id uuid, _inspector_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.reports r
    WHERE r.assigned_user_id = _inspector_id
      AND public.has_tenant_access(_tenant_id, r.property_id)
  )
$$;

-- 2) Recreate profiles SELECT policies as PERMISSIVE and avoid recursion

-- Drop the recursive tenant policy (if present)
DROP POLICY IF EXISTS "Tenants can view inspector profiles for their scheduled reports" ON public.profiles;

CREATE POLICY "Tenants can view inspector profiles for their scheduled reports"
ON public.profiles
AS PERMISSIVE
FOR SELECT
USING (public.can_tenant_view_inspector_profile(auth.uid(), id));

-- Ensure org-scoped viewing is PERMISSIVE
DROP POLICY IF EXISTS "Authenticated users can view profiles in their org" ON public.profiles;

CREATE POLICY "Authenticated users can view profiles in their org"
ON public.profiles
AS PERMISSIVE
FOR SELECT
USING (org_id = public.get_user_org_id(auth.uid()));

-- Always allow users to read their own profile (helps bootstrap when org policies change)
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;

CREATE POLICY "Users can view own profile"
ON public.profiles
AS PERMISSIVE
FOR SELECT
USING (id = auth.uid());
