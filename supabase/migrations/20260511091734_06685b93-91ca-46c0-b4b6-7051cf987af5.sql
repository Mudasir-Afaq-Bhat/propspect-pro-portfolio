
-- 1) report_tenants table: per-report tenant assignments
CREATE TABLE public.report_tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  tenant_user_id uuid NULL,
  email text NOT NULL,
  name text NULL,
  invitation_id uuid NULL,
  signed_at timestamptz NULL,
  signature_id uuid NULL,
  created_by uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX report_tenants_report_email_key
  ON public.report_tenants (report_id, lower(email));
CREATE INDEX report_tenants_tenant_user_id_idx ON public.report_tenants (tenant_user_id);
CREATE INDEX report_tenants_email_idx ON public.report_tenants (lower(email));
CREATE INDEX report_tenants_report_id_idx ON public.report_tenants (report_id);

ALTER TABLE public.report_tenants ENABLE ROW LEVEL SECURITY;

-- Org members manage assignments for their reports
CREATE POLICY "Org members can view report_tenants"
  ON public.report_tenants FOR SELECT
  USING (public.get_report_org_id(report_id) = public.get_user_org_id(auth.uid()));

CREATE POLICY "Admins can manage report_tenants"
  ON public.report_tenants FOR ALL
  USING (
    public.get_report_org_id(report_id) = public.get_user_org_id(auth.uid())
    AND (public.has_elevated_role(auth.uid()) OR public.is_developer(auth.uid()))
  )
  WITH CHECK (
    public.get_report_org_id(report_id) = public.get_user_org_id(auth.uid())
    AND (public.has_elevated_role(auth.uid()) OR public.is_developer(auth.uid()))
  );

CREATE POLICY "Developers full access to report_tenants"
  ON public.report_tenants FOR ALL
  USING (public.is_developer(auth.uid()))
  WITH CHECK (public.is_developer(auth.uid()));

-- Tenants can view their own assignment row (by user_id or email)
CREATE POLICY "Tenants can view their own report_tenants"
  ON public.report_tenants FOR SELECT
  USING (
    tenant_user_id = auth.uid()
    OR lower(email) = lower((SELECT email FROM public.profiles WHERE id = auth.uid()))
  );

-- updated_at
CREATE TRIGGER report_tenants_set_updated_at
  BEFORE UPDATE ON public.report_tenants
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2) Allow assigned tenants to view their report and its content
CREATE POLICY "Assigned tenants can view report"
  ON public.reports FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.report_tenants rt
      WHERE rt.report_id = reports.id
        AND (
          rt.tenant_user_id = auth.uid()
          OR lower(rt.email) = lower((SELECT email FROM public.profiles WHERE id = auth.uid()))
        )
    )
  );

CREATE POLICY "Assigned tenants can view report sections"
  ON public.report_sections FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.report_tenants rt
      WHERE rt.report_id = report_sections.report_id
        AND (
          rt.tenant_user_id = auth.uid()
          OR lower(rt.email) = lower((SELECT email FROM public.profiles WHERE id = auth.uid()))
        )
    )
  );

CREATE POLICY "Assigned tenants can view report items"
  ON public.report_items FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.report_sections s
      JOIN public.report_tenants rt ON rt.report_id = s.report_id
      WHERE s.id = report_items.section_id
        AND (
          rt.tenant_user_id = auth.uid()
          OR lower(rt.email) = lower((SELECT email FROM public.profiles WHERE id = auth.uid()))
        )
    )
  );

CREATE POLICY "Assigned tenants can view report media"
  ON public.media FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.report_tenants rt
      WHERE rt.report_id = media.report_id
        AND (
          rt.tenant_user_id = auth.uid()
          OR lower(rt.email) = lower((SELECT email FROM public.profiles WHERE id = auth.uid()))
        )
    )
  );

CREATE POLICY "Assigned tenants can view signatures"
  ON public.signatures FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.report_tenants rt
      WHERE rt.report_id = signatures.report_id
        AND (
          rt.tenant_user_id = auth.uid()
          OR lower(rt.email) = lower((SELECT email FROM public.profiles WHERE id = auth.uid()))
        )
    )
  );

-- Tenants need to insert their own signature
CREATE POLICY "Assigned tenants can insert their signature"
  ON public.signatures FOR INSERT
  WITH CHECK (
    role = 'tenant'
    AND EXISTS (
      SELECT 1 FROM public.report_tenants rt
      WHERE rt.report_id = signatures.report_id
        AND (
          rt.tenant_user_id = auth.uid()
          OR lower(rt.email) = lower((SELECT email FROM public.profiles WHERE id = auth.uid()))
        )
    )
  );

-- 3) Trigger on signatures: link to report_tenants and finalize when complete
CREATE OR REPLACE FUNCTION public.handle_tenant_signature()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _signer_email text;
  _total int;
  _signed int;
BEGIN
  IF NEW.role <> 'tenant' THEN
    RETURN NEW;
  END IF;

  -- Resolve the signer's email from the signature row or auth user
  _signer_email := lower(coalesce(
    (SELECT email FROM public.profiles WHERE id = auth.uid()),
    NEW.name
  ));

  -- Mark the matching report_tenants row as signed
  UPDATE public.report_tenants
     SET signed_at = NEW.signed_at,
         signature_id = NEW.id,
         tenant_user_id = COALESCE(tenant_user_id, auth.uid())
   WHERE report_id = NEW.report_id
     AND signed_at IS NULL
     AND (
       tenant_user_id = auth.uid()
       OR lower(email) = _signer_email
     );

  -- If all assigned tenants have signed, finalize the report
  SELECT COUNT(*), COUNT(signed_at)
    INTO _total, _signed
    FROM public.report_tenants
   WHERE report_id = NEW.report_id;

  IF _total > 0 AND _total = _signed THEN
    UPDATE public.reports
       SET status = 'finalized',
           workflow_state = 'completed',
           finalized_at = now()
     WHERE id = NEW.report_id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER tr_handle_tenant_signature
  AFTER INSERT ON public.signatures
  FOR EACH ROW EXECUTE FUNCTION public.handle_tenant_signature();

-- 4) On new user signup, link any pending report_tenants rows by email
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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

  IF lower(user_email) = 'mudasirafaq31@gmail.com' THEN
    INSERT INTO public.profiles (id, name, email, org_id, locale)
    VALUES (NEW.id, user_name, user_email, NULL, user_locale)
    ON CONFLICT (id) DO UPDATE SET org_id = NULL;
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'developer')
    ON CONFLICT (user_id, role) DO NOTHING;
    UPDATE public.invitations SET used_at = now() WHERE email = user_email AND used_at IS NULL;
    RETURN NEW;
  END IF;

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

    -- Link pending report_tenants assignments by email
    UPDATE public.report_tenants
       SET tenant_user_id = NEW.id
     WHERE lower(email) = lower(user_email)
       AND tenant_user_id IS NULL;

    RETURN NEW;
  END IF;

  INSERT INTO public.profiles (id, name, email, org_id, locale)
  VALUES (NEW.id, user_name, user_email, NULL, user_locale);

  -- Link pending report_tenants assignments by email even without org invite
  UPDATE public.report_tenants
     SET tenant_user_id = NEW.id
   WHERE lower(email) = lower(user_email)
     AND tenant_user_id IS NULL;

  RETURN NEW;
END;
$$;
