-- Reorder handle_new_user: explicit org_name wins over pending invitation
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  new_org_id uuid;
  user_name text;
  user_email text;
  user_locale text;
  user_org_name text;
  pending_invitation record;
BEGIN
  IF NEW.email IS NULL OR NEW.email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
    RAISE EXCEPTION 'Invalid email format';
  END IF;

  user_name := COALESCE(
    substring(NEW.raw_user_meta_data->>'name' FROM 1 FOR 100),
    substring(NEW.email FROM '^[^@]+')
  );
  user_name := regexp_replace(user_name, '[<>"''\\;]', '', 'g');
  IF user_name IS NULL OR trim(user_name) = '' THEN
    user_name := substring(NEW.email FROM '^[^@]+');
  END IF;

  user_email := NEW.email;

  user_locale := COALESCE(NEW.raw_user_meta_data->>'locale', 'en');
  IF user_locale !~ '^[a-z]{2}$' THEN
    user_locale := 'en';
  END IF;

  user_org_name := NULLIF(trim(NEW.raw_user_meta_data->>'org_name'), '');
  IF user_org_name IS NOT NULL THEN
    user_org_name := substring(regexp_replace(user_org_name, '[<>"''\\;]', '', 'g') FROM 1 FOR 120);
  END IF;

  -- 1) Explicit "create new org" wins
  IF user_org_name IS NOT NULL THEN
    INSERT INTO public.organizations (name, locale_default)
    VALUES (user_org_name, user_locale)
    RETURNING id INTO new_org_id;

    INSERT INTO public.profiles (id, name, email, org_id, locale)
    VALUES (NEW.id, user_name, user_email, new_org_id, user_locale);

    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'owner');

    -- Auto-expire any pending invitations for this email so they can't fire later
    UPDATE public.invitations SET used_at = now()
    WHERE email = user_email AND used_at IS NULL;

    INSERT INTO public.audits (org_id, entity_type, entity_id, action, user_id, metadata_json)
    VALUES (new_org_id, 'user', NEW.id, 'create', NEW.id,
      jsonb_build_object('email', NEW.email, 'source', 'signup_create_org', 'created_at', now()));

    RETURN NEW;
  END IF;

  -- 2) Pending invitation
  SELECT * INTO pending_invitation
  FROM public.invitations
  WHERE email = user_email
    AND used_at IS NULL
    AND expires_at > now()
  ORDER BY created_at DESC
  LIMIT 1;

  IF pending_invitation.id IS NOT NULL THEN
    new_org_id := pending_invitation.org_id;

    INSERT INTO public.profiles (id, name, email, org_id, locale)
    VALUES (NEW.id, user_name, user_email, new_org_id, user_locale);

    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, pending_invitation.role)
    ON CONFLICT (user_id, role) DO NOTHING;

    -- Mark this and any other pending invites for this email as used
    UPDATE public.invitations SET used_at = now()
    WHERE email = user_email AND used_at IS NULL;

    INSERT INTO public.audits (org_id, entity_type, entity_id, action, user_id, metadata_json)
    VALUES (new_org_id, 'user', NEW.id, 'invitation_accepted', NEW.id,
      jsonb_build_object('email', NEW.email, 'role', pending_invitation.role,
        'invitation_id', pending_invitation.id, 'created_at', now()));

    RETURN NEW;
  END IF;

  -- 3) Orphan: profile only
  INSERT INTO public.profiles (id, name, email, org_id, locale)
  VALUES (NEW.id, user_name, user_email, NULL, user_locale);

  RETURN NEW;
END;
$function$;