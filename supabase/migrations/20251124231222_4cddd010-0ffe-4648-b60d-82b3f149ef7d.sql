-- Drop the duplicate function and trigger that was incorrectly created
DROP TRIGGER IF EXISTS on_auth_user_created_handle_invitation ON auth.users;
DROP FUNCTION IF EXISTS public.handle_user_signup_with_invitation();

-- Create the correct trigger for the existing handle_new_user() function
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();