CREATE OR REPLACE FUNCTION public.start_report_amendment(_report_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _caller uuid := auth.uid();
  _caller_org uuid;
  _report_org uuid;
  _current_status report_status;
BEGIN
  IF _caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  _caller_org := public.get_user_org_id(_caller);
  SELECT org_id, status INTO _report_org, _current_status
    FROM public.reports WHERE id = _report_id;

  IF _report_org IS NULL THEN
    RAISE EXCEPTION 'Report not found';
  END IF;

  IF _caller_org IS NULL OR _caller_org <> _report_org
     OR NOT (public.has_elevated_role(_caller) OR public.is_developer(_caller)) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF _current_status <> 'finalized'::report_status THEN
    RAISE EXCEPTION 'Report must be finalized to start an amendment';
  END IF;

  -- Refresh snapshot for every item under this report
  UPDATE public.report_items i
     SET amendment_baseline_json = jsonb_build_object(
       'notes', i.notes,
       'condition', i.condition,
       'condition_text', COALESCE(i.findings_json->>'condition_text', NULL),
       'change_statement', i.change_statement,
       'captured_at', to_jsonb(now())
     )
   WHERE i.section_id IN (SELECT id FROM public.report_sections WHERE report_id = _report_id);

  UPDATE public.reports
     SET status = 'amending'::report_status,
         last_amended_at = now()
   WHERE id = _report_id;

  INSERT INTO public.audits (org_id, entity_type, entity_id, action, user_id, metadata_json)
  VALUES (_report_org, 'report', _report_id, 'amendment_started', _caller,
          jsonb_build_object('at', now()));

  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.refinalize_report(_report_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _caller uuid := auth.uid();
  _caller_org uuid;
  _report_org uuid;
  _current_status report_status;
BEGIN
  IF _caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  _caller_org := public.get_user_org_id(_caller);
  SELECT org_id, status INTO _report_org, _current_status
    FROM public.reports WHERE id = _report_id;

  IF _report_org IS NULL THEN
    RAISE EXCEPTION 'Report not found';
  END IF;

  IF _caller_org IS NULL OR _caller_org <> _report_org
     OR NOT (public.has_elevated_role(_caller) OR public.is_developer(_caller)) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF _current_status <> 'amending'::report_status THEN
    RAISE EXCEPTION 'Report is not in amending state';
  END IF;

  UPDATE public.reports
     SET status = 'finalized'::report_status,
         finalized_at = COALESCE(finalized_at, now())
   WHERE id = _report_id;

  INSERT INTO public.audits (org_id, entity_type, entity_id, action, user_id, metadata_json)
  VALUES (_report_org, 'report', _report_id, 'report_refinalized', _caller,
          jsonb_build_object('at', now()));

  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.start_report_amendment(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.refinalize_report(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_report_amendment(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.refinalize_report(uuid) TO authenticated;