CREATE OR REPLACE FUNCTION public.get_invitation_by_token(_token uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'id', i.id,
    'email', i.email,
    'role', i.role,
    'org_id', i.org_id,
    'org_name', o.name,
    'expires_at', i.expires_at,
    'used_at', i.used_at
  )
  FROM public.invitations i
  LEFT JOIN public.organizations o ON o.id = i.org_id
  WHERE i.token = _token
    AND i.used_at IS NULL
    AND i.expires_at > now()
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_invitation_by_token(uuid) TO anon, authenticated;