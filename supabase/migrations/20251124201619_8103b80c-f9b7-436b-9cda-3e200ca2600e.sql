-- Update handle_new_user to check for invitations first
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
  pending_invitation record;
BEGIN
  -- Validate email format
  IF NEW.email IS NULL OR NEW.email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
    RAISE EXCEPTION 'Invalid email format';
  END IF;
  
  -- Sanitize and validate name input
  user_name := COALESCE(
    substring(NEW.raw_user_meta_data->>'name' FROM 1 FOR 100),
    substring(NEW.email FROM '^[^@]+')
  );
  
  -- Remove potentially dangerous characters from name
  user_name := regexp_replace(user_name, '[<>"''\\;]', '', 'g');
  
  -- Ensure name is not empty after sanitization
  IF user_name IS NULL OR trim(user_name) = '' THEN
    user_name := substring(NEW.email FROM '^[^@]+');
  END IF;
  
  user_email := NEW.email;
  
  -- Validate and sanitize locale
  user_locale := COALESCE(NEW.raw_user_meta_data->>'locale', 'en');
  IF user_locale !~ '^[a-z]{2}$' THEN
    user_locale := 'en';
  END IF;

  -- Check for pending invitation
  SELECT * INTO pending_invitation
  FROM public.invitations
  WHERE email = user_email
    AND used_at IS NULL
    AND expires_at > now()
  ORDER BY created_at DESC
  LIMIT 1;

  IF pending_invitation.id IS NOT NULL THEN
    -- User has a pending invitation - join that organization
    new_org_id := pending_invitation.org_id;
    
    -- Create user profile with invitation org
    INSERT INTO public.profiles (id, name, email, org_id, locale)
    VALUES (
      NEW.id,
      user_name,
      user_email,
      new_org_id,
      user_locale
    );
    
    -- Assign role from invitation
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, pending_invitation.role);
    
    -- Mark invitation as used
    UPDATE public.invitations
    SET used_at = now()
    WHERE id = pending_invitation.id;
    
    -- Log invitation acceptance
    INSERT INTO public.audits (org_id, entity_type, entity_id, action, user_id, metadata_json)
    VALUES (
      new_org_id,
      'user',
      NEW.id,
      'invitation_accepted',
      NEW.id,
      jsonb_build_object(
        'email', NEW.email,
        'role', pending_invitation.role,
        'invitation_id', pending_invitation.id,
        'created_at', now()
      )
    );
  ELSE
    -- No invitation - create new organization (existing behavior)
    INSERT INTO public.organizations (name, locale_default)
    VALUES (
      user_name || '''s Organization',
      user_locale
    )
    RETURNING id INTO new_org_id;
    
    -- Create user profile
    INSERT INTO public.profiles (id, name, email, org_id, locale)
    VALUES (
      NEW.id,
      user_name,
      user_email,
      new_org_id,
      user_locale
    );
    
    -- Assign owner role
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'owner');
    
    -- Log user creation
    INSERT INTO public.audits (org_id, entity_type, entity_id, action, user_id, metadata_json)
    VALUES (
      new_org_id,
      'user',
      NEW.id,
      'create',
      NEW.id,
      jsonb_build_object(
        'email', NEW.email,
        'source', 'signup',
        'created_at', now()
      )
    );
  END IF;
  
  RETURN NEW;
END;
$function$;