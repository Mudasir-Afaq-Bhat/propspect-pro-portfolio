-- Drop the overly permissive notifications INSERT policy
DROP POLICY IF EXISTS "Service role can insert notifications" ON public.notifications;