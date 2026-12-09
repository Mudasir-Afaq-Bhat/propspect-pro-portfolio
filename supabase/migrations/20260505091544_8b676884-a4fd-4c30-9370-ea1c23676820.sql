
DROP POLICY IF EXISTS "Inspectors can create reports" ON public.reports;
DROP POLICY IF EXISTS "Org members can update reports" ON public.reports;

CREATE POLICY "Admins can create reports"
  ON public.reports FOR INSERT
  WITH CHECK (
    org_id = get_user_org_id(auth.uid())
    AND (has_elevated_role(auth.uid()) OR is_developer(auth.uid()))
  );

CREATE POLICY "Agents can create booking requests"
  ON public.reports FOR INSERT
  WITH CHECK (
    org_id = get_user_org_id(auth.uid())
    AND is_agent(auth.uid())
    AND workflow_state = 'requested'::workflow_state
    AND assigned_user_id IS NULL
  );

CREATE POLICY "Admins can update reports"
  ON public.reports FOR UPDATE
  USING (
    org_id = get_user_org_id(auth.uid())
    AND (has_elevated_role(auth.uid()) OR is_developer(auth.uid()))
  )
  WITH CHECK (
    org_id = get_user_org_id(auth.uid())
    AND (has_elevated_role(auth.uid()) OR is_developer(auth.uid()))
  );

CREATE POLICY "Agents can update own pending requests"
  ON public.reports FOR UPDATE
  USING (
    org_id = get_user_org_id(auth.uid())
    AND is_agent(auth.uid())
    AND created_by = auth.uid()
    AND workflow_state = 'requested'::workflow_state
  )
  WITH CHECK (
    org_id = get_user_org_id(auth.uid())
    AND is_agent(auth.uid())
    AND created_by = auth.uid()
  );

CREATE POLICY "Clerks can update assigned reports"
  ON public.reports FOR UPDATE
  USING (
    org_id = get_user_org_id(auth.uid())
    AND is_field_user(auth.uid())
    AND assigned_user_id = auth.uid()
    AND workflow_state IN ('assigned'::workflow_state, 'in_progress'::workflow_state)
  )
  WITH CHECK (
    org_id = get_user_org_id(auth.uid())
    AND assigned_user_id = auth.uid()
  );

CREATE OR REPLACE FUNCTION public.notify_booking_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _property_address text;
  _admin record;
BEGIN
  IF NEW.workflow_state = 'requested'::workflow_state THEN
    SELECT p.address_line1 || ', ' || p.city
      INTO _property_address
      FROM properties p WHERE p.id = NEW.property_id;

    FOR _admin IN
      SELECT pr.id
      FROM profiles pr
      JOIN user_roles ur ON ur.user_id = pr.id
      WHERE pr.org_id = NEW.org_id
        AND ur.role IN ('owner','manager')
    LOOP
      INSERT INTO public.notifications (user_id, type, title, message, action_url, metadata)
      VALUES (
        _admin.id,
        'booking_request',
        'New Booking Request',
        'An agent requested a ' ||
          CASE NEW.type::text WHEN 'check_in' THEN 'Check-In' WHEN 'check_out' THEN 'Check-Out' ELSE 'inspection' END ||
          ' at ' || COALESCE(_property_address, 'a property') ||
          COALESCE(' for ' || to_char(NEW.scheduled_at, 'DD Mon YYYY HH24:MI'), ''),
        '/reports/' || NEW.id,
        jsonb_build_object('report_id', NEW.id, 'requested_by', NEW.created_by)
      );
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_booking_request ON public.reports;
CREATE TRIGGER trg_notify_booking_request
  AFTER INSERT ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_booking_request();
