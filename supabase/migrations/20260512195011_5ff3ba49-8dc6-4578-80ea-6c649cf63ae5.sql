CREATE OR REPLACE FUNCTION public.seed_report_from_template(_report_id uuid, _template_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _schema jsonb;
  _room jsonb;
  _section_id uuid;
  _item jsonb;
BEGIN
  IF _template_id IS NULL OR _report_id IS NULL THEN
    RETURN;
  END IF;

  SELECT json_schema INTO _schema FROM public.templates WHERE id = _template_id;
  IF _schema IS NULL OR _schema->'rooms' IS NULL OR jsonb_typeof(_schema->'rooms') <> 'array' THEN
    RETURN;
  END IF;

  FOR _room IN SELECT * FROM jsonb_array_elements(_schema->'rooms')
  LOOP
    INSERT INTO public.report_sections (report_id, title, key, section_order)
    VALUES (
      _report_id,
      COALESCE(_room->>'name', 'Room'),
      'room_' || COALESCE(_room->>'id', _room->>'name', gen_random_uuid()::text),
      COALESCE((_room->>'order')::int, 0)
    )
    RETURNING id INTO _section_id;

    IF _room->'items' IS NOT NULL AND jsonb_typeof(_room->'items') = 'array' THEN
      FOR _item IN SELECT * FROM jsonb_array_elements(_room->'items')
      LOOP
        INSERT INTO public.report_items (section_id, name, condition, notes)
        VALUES (
          _section_id,
          COALESCE(_item->>'name', 'Item'),
          'good'::condition_rating,
          ''
        );
      END LOOP;
    END IF;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.auto_seed_report_from_template()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _has_sections boolean;
BEGIN
  IF NEW.template_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.template_id IS NOT DISTINCT FROM OLD.template_id THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.report_sections WHERE report_id = NEW.id) INTO _has_sections;
  IF _has_sections THEN
    RETURN NEW;
  END IF;

  PERFORM public.seed_report_from_template(NEW.id, NEW.template_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_seed_report_from_template_ins ON public.reports;
CREATE TRIGGER trg_auto_seed_report_from_template_ins
AFTER INSERT ON public.reports
FOR EACH ROW
EXECUTE FUNCTION public.auto_seed_report_from_template();

DROP TRIGGER IF EXISTS trg_auto_seed_report_from_template_upd ON public.reports;
CREATE TRIGGER trg_auto_seed_report_from_template_upd
AFTER UPDATE OF template_id ON public.reports
FOR EACH ROW
EXECUTE FUNCTION public.auto_seed_report_from_template();

DO $$
DECLARE
  _r record;
BEGIN
  FOR _r IN
    SELECT r.id, r.template_id
    FROM public.reports r
    WHERE r.template_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM public.report_sections s WHERE s.report_id = r.id)
  LOOP
    PERFORM public.seed_report_from_template(_r.id, _r.template_id);
  END LOOP;
END$$;