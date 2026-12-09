-- Fix profiles RLS policies to eliminate infinite recursion
-- The "Anonymous users cannot access profiles" with RESTRICTIVE + USING(false) 
-- blocks ALL access including authenticated users because restrictive policies combine with AND

-- Drop the problematic restrictive policy that blocks all access
DROP POLICY IF EXISTS "Anonymous users cannot access profiles" ON public.profiles;

-- The remaining SELECT policies will work correctly:
-- - "Authenticated users can view profiles in their org" uses get_user_org_id() which is SECURITY DEFINER
-- - "Tenants can view inspector profiles for their scheduled reports" works via has_tenant_access()
-- - "Users can view own profile" allows viewing self