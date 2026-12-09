
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS baseline_report_id uuid;

CREATE INDEX IF NOT EXISTS idx_reports_baseline_report_id
  ON public.reports(baseline_report_id);

CREATE OR REPLACE FUNCTION public.clone_report_from_baseline(
  _new_report_id uuid,
  _baseline_report_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _caller_org uuid;
  _new_org uuid;
  _base_org uuid;
  _section record;
  _item record;
  _media record;
  _new_section_id uuid;
  _new_item_id uuid;
  _section_map jsonb := '{}'::jsonb;
  _item_map jsonb := '{}'::jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  _caller_org := public.get_user_org_id(auth.uid());
  _new_org := public.get_report_org_id(_new_report_id);
  _base_org := public.get_report_org_id(_baseline_report_id);

  IF _caller_org IS NULL OR _new_org IS NULL OR _base_org IS NULL
     OR _caller_org <> _new_org OR _caller_org <> _base_org THEN
    RAISE EXCEPTION 'Cross-organization clone not allowed';
  END IF;

  -- Wipe any auto-seeded content on the new report
  DELETE FROM public.report_sections WHERE report_id = _new_report_id;
  DELETE FROM public.report_checklists WHERE report_id = _new_report_id;
  DELETE FROM public.condition_summaries WHERE report_id = _new_report_id;
  DELETE FROM public.media WHERE report_id = _new_report_id;

  -- Sections
  FOR _section IN
    SELECT id, title, key, section_order, json_data
    FROM public.report_sections
    WHERE report_id = _baseline_report_id
    ORDER BY section_order
  LOOP
    INSERT INTO public.report_sections (report_id, title, key, section_order, json_data)
    VALUES (_new_report_id, _section.title, _section.key, _section.section_order, _section.json_data)
    RETURNING id INTO _new_section_id;

    _section_map := _section_map || jsonb_build_object(_section.id::text, _new_section_id::text);

    -- Items in this section
    FOR _item IN
      SELECT id, name, condition, notes, findings_json, item_order
      FROM public.report_items
      WHERE section_id = _section.id
      ORDER BY item_order
    LOOP
      INSERT INTO public.report_items (section_id, name, condition, notes, findings_json, item_order)
      VALUES (_new_section_id, _item.name, _item.condition, _item.notes, _item.findings_json, _item.item_order)
      RETURNING id INTO _new_item_id;

      _item_map := _item_map || jsonb_build_object(_item.id::text, _new_item_id::text);
    END LOOP;
  END LOOP;

  -- Checklist
  INSERT INTO public.report_checklists (
    report_id, electricity_working, water_working, heating_working,
    odor_present, odor_description, pets_present, pets_allowed, pet_notes,
    smoking_evidence, smoking_allowed, keys_count, keys_description, keys_photo_url,
    fire_alarm_working, fire_alarm_notes, carbon_monoxide_alarm,
    smoke_detectors_count, cleaning_required, cleaning_notes
  )
  SELECT _new_report_id, electricity_working, water_working, heating_working,
         odor_present, odor_description, pets_present, pets_allowed, pet_notes,
         smoking_evidence, smoking_allowed, keys_count, keys_description, keys_photo_url,
         fire_alarm_working, fire_alarm_notes, carbon_monoxide_alarm,
         smoke_detectors_count, cleaning_required, cleaning_notes
  FROM public.report_checklists
  WHERE report_id = _baseline_report_id;

  -- Condition summary
  INSERT INTO public.condition_summaries (
    report_id, overall_condition, walls_condition, floors_condition,
    ceilings_condition, windows_condition, doors_condition,
    kitchen_condition, bathroom_condition, general_notes, maintenance_required
  )
  SELECT _new_report_id, overall_condition, walls_condition, floors_condition,
         ceilings_condition, windows_condition, doors_condition,
         kitchen_condition, bathroom_condition, general_notes, maintenance_required
  FROM public.condition_summaries
  WHERE report_id = _baseline_report_id;

  -- Media (point to the same storage url, tag as baseline)
  FOR _media IN
    SELECT id, item_id, type, url, caption, annotations_json, room_name
    FROM public.media
    WHERE report_id = _baseline_report_id
  LOOP
    INSERT INTO public.media (report_id, item_id, type, url, caption, room_name, annotations_json)
    VALUES (
      _new_report_id,
      CASE
        WHEN _media.item_id IS NOT NULL AND _item_map ? _media.item_id::text
          THEN (_item_map ->> _media.item_id::text)::uuid
        ELSE NULL
      END,
      _media.type,
      _media.url,
      _media.caption,
      _media.room_name,
      COALESCE(_media.annotations_json, '{}'::jsonb) || jsonb_build_object(
        'source', 'baseline',
        'origin_report_id', _baseline_report_id,
        'origin_media_id', _media.id,
        'origin_item_id', _media.item_id
      )
    );
  END LOOP;

  -- Mark baseline reference on the new report
  UPDATE public.reports
     SET baseline_report_id = _baseline_report_id
   WHERE id = _new_report_id;

  RETURN jsonb_build_object(
    'success', true,
    'sections_copied', (SELECT count(*) FROM public.report_sections WHERE report_id = _new_report_id),
    'items_copied', (SELECT count(*) FROM public.report_items i
                       JOIN public.report_sections s ON s.id = i.section_id
                      WHERE s.report_id = _new_report_id),
    'media_copied', (SELECT count(*) FROM public.media WHERE report_id = _new_report_id)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.clone_report_from_baseline(uuid, uuid) TO authenticated;
