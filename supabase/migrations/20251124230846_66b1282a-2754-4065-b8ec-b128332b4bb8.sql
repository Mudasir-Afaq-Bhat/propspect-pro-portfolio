-- Create a function to automatically process invitations on user signup
CREATE OR REPLACE FUNCTION public.handle_user_signup_with_invitation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  pending_invitation RECORD;
  new_org_id uuid;
  invitation_role app_role;
BEGIN
  -- Look for a pending invitation for this email
  SELECT * INTO pending_invitation
  FROM public.invitations
  WHERE email = NEW.email
    AND used_at IS NULL
    AND expires_at > NOW()
  ORDER BY created_at DESC
  LIMIT 1;

  -- If invitation found, process it
  IF pending_invitation.id IS NOT NULL THEN
    new_org_id := pending_invitation.org_id;
    invitation_role := pending_invitation.role;

    -- Update the profile with organization
    UPDATE public.profiles
    SET org_id = new_org_id
    WHERE id = NEW.id;

    -- Create user role
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, invitation_role)
    ON CONFLICT (user_id) DO NOTHING;

    -- Mark invitation as used
    UPDATE public.invitations
    SET used_at = NOW()
    WHERE id = pending_invitation.id;

    RAISE LOG 'Processed invitation % for user % with role % in org %', 
      pending_invitation.id, NEW.id, invitation_role, new_org_id;
  ELSE
    -- No invitation found - create a new organization for this user as owner
    INSERT INTO public.organizations (name)
    VALUES (COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)) || '''s Organization')
    RETURNING id INTO new_org_id;

    -- Update profile with new org
    UPDATE public.profiles
    SET org_id = new_org_id
    WHERE id = NEW.id;

    -- Give them owner role
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'owner')
    ON CONFLICT (user_id) DO NOTHING;

    RAISE LOG 'Created new organization % for user % as owner', new_org_id, NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

-- Drop existing trigger if it exists
DROP TRIGGER IF EXISTS on_auth_user_created_handle_invitation ON auth.users;

-- Create trigger to run after user is created
CREATE TRIGGER on_auth_user_created_handle_invitation
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_user_signup_with_invitation();