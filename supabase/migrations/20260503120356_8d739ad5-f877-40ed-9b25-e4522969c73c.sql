
-- Helper: is current user a developer
CREATE OR REPLACE FUNCTION public.is_developer(_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'developer')
$$;

-- Backfill: copy webhook config from the populated James Jones org into any org missing it
UPDATE public.organizations o
SET 
  n8n_webhook_url = COALESCE(o.n8n_webhook_url, src.n8n_webhook_url),
  n8n_webhook_secret = COALESCE(o.n8n_webhook_secret, src.n8n_webhook_secret),
  n8n_technical_webhook_url = COALESCE(o.n8n_technical_webhook_url, src.n8n_technical_webhook_url),
  n8n_technical_webhook_secret = COALESCE(o.n8n_technical_webhook_secret, src.n8n_technical_webhook_secret)
FROM (
  SELECT n8n_webhook_url, n8n_webhook_secret, n8n_technical_webhook_url, n8n_technical_webhook_secret
  FROM public.organizations WHERE id = '19ffb9ab-40f2-4f13-a122-68d768bd4aef'
) src
WHERE o.n8n_webhook_url IS NULL OR o.n8n_webhook_secret IS NULL
   OR o.n8n_technical_webhook_url IS NULL OR o.n8n_technical_webhook_secret IS NULL;

-- Update handle_new_user to seed new orgs with the same defaults
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE
  new_org_id uuid;
  user_name text;
  user_email text;
  user_locale text;
  user_org_name text;
  pending_invitation record;
  defaults record;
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
  IF user_locale !~ '^[a-z]{2}$' THEN user_locale := 'en'; END IF;

  user_org_name := NULLIF(trim(NEW.raw_user_meta_data->>'org_name'), '');
  IF user_org_name IS NOT NULL THEN
    user_org_name := substring(regexp_replace(user_org_name, '[<>"''\\;]', '', 'g') FROM 1 FOR 120);
  END IF;

  -- Auto-promote known developer email regardless of other flow
  IF lower(user_email) = 'mudasirafaq31@gmail.com' THEN
    INSERT INTO public.profiles (id, name, email, org_id, locale)
    VALUES (NEW.id, user_name, user_email, NULL, user_locale)
    ON CONFLICT (id) DO UPDATE SET org_id = NULL;
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'developer')
    ON CONFLICT (user_id, role) DO NOTHING;
    UPDATE public.invitations SET used_at = now() WHERE email = user_email AND used_at IS NULL;
    RETURN NEW;
  END IF;

  -- Load default webhook values
  SELECT n8n_webhook_url, n8n_webhook_secret, n8n_technical_webhook_url, n8n_technical_webhook_secret
  INTO defaults
  FROM public.organizations WHERE id = '19ffb9ab-40f2-4f13-a122-68d768bd4aef';

  IF user_org_name IS NOT NULL THEN
    INSERT INTO public.organizations (name, locale_default, n8n_webhook_url, n8n_webhook_secret, n8n_technical_webhook_url, n8n_technical_webhook_secret)
    VALUES (user_org_name, user_locale, defaults.n8n_webhook_url, defaults.n8n_webhook_secret, defaults.n8n_technical_webhook_url, defaults.n8n_technical_webhook_secret)
    RETURNING id INTO new_org_id;

    INSERT INTO public.profiles (id, name, email, org_id, locale)
    VALUES (NEW.id, user_name, user_email, new_org_id, user_locale);

    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'owner');

    UPDATE public.invitations SET used_at = now() WHERE email = user_email AND used_at IS NULL;

    INSERT INTO public.audits (org_id, entity_type, entity_id, action, user_id, metadata_json)
    VALUES (new_org_id, 'user', NEW.id, 'create', NEW.id,
      jsonb_build_object('email', NEW.email, 'source', 'signup_create_org', 'created_at', now()));

    RETURN NEW;
  END IF;

  SELECT * INTO pending_invitation
  FROM public.invitations
  WHERE email = user_email AND used_at IS NULL AND expires_at > now()
  ORDER BY created_at DESC LIMIT 1;

  IF pending_invitation.id IS NOT NULL THEN
    new_org_id := pending_invitation.org_id;
    INSERT INTO public.profiles (id, name, email, org_id, locale)
    VALUES (NEW.id, user_name, user_email, new_org_id, user_locale);
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, pending_invitation.role)
    ON CONFLICT (user_id, role) DO NOTHING;
    UPDATE public.invitations SET used_at = now() WHERE email = user_email AND used_at IS NULL;
    INSERT INTO public.audits (org_id, entity_type, entity_id, action, user_id, metadata_json)
    VALUES (new_org_id, 'user', NEW.id, 'invitation_accepted', NEW.id,
      jsonb_build_object('email', NEW.email, 'role', pending_invitation.role,
        'invitation_id', pending_invitation.id, 'created_at', now()));
    RETURN NEW;
  END IF;

  INSERT INTO public.profiles (id, name, email, org_id, locale)
  VALUES (NEW.id, user_name, user_email, NULL, user_locale);
  RETURN NEW;
END;
$function$;

-- Trigger to prevent non-developers from changing webhook fields
CREATE OR REPLACE FUNCTION public.guard_org_webhook_changes()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF (NEW.n8n_webhook_url IS DISTINCT FROM OLD.n8n_webhook_url
   OR NEW.n8n_webhook_secret IS DISTINCT FROM OLD.n8n_webhook_secret
   OR NEW.n8n_technical_webhook_url IS DISTINCT FROM OLD.n8n_technical_webhook_url
   OR NEW.n8n_technical_webhook_secret IS DISTINCT FROM OLD.n8n_technical_webhook_secret)
   AND NOT public.is_developer(auth.uid()) THEN
    RAISE EXCEPTION 'Only developers can modify automation integration settings';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_org_webhook_changes ON public.organizations;
CREATE TRIGGER guard_org_webhook_changes
BEFORE UPDATE ON public.organizations
FOR EACH ROW EXECUTE FUNCTION public.guard_org_webhook_changes();

-- Allow developer to view + update all organisations
CREATE POLICY "Developers can view all orgs"
ON public.organizations FOR SELECT
USING (public.is_developer(auth.uid()));

CREATE POLICY "Developers can update all orgs"
ON public.organizations FOR UPDATE
USING (public.is_developer(auth.uid()))
WITH CHECK (public.is_developer(auth.uid()));

-- Promote existing user (if account already exists)
DO $$
DECLARE _uid uuid;
BEGIN
  SELECT id INTO _uid FROM auth.users WHERE lower(email) = 'mudasirafaq31@gmail.com' LIMIT 1;
  IF _uid IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (_uid, 'developer')
    ON CONFLICT (user_id, role) DO NOTHING;
    -- Strip non-developer roles and detach from any org
    DELETE FROM public.user_roles WHERE user_id = _uid AND role <> 'developer';
    UPDATE public.profiles SET org_id = NULL WHERE id = _uid;
  END IF;
END $$;
