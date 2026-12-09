
CREATE TABLE public.media_items (
  media_id uuid NOT NULL REFERENCES public.media(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.report_items(id) ON DELETE CASCADE,
  confidence numeric NULL,
  auto_classified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (media_id, item_id)
);

CREATE INDEX idx_media_items_item ON public.media_items(item_id);
CREATE INDEX idx_media_items_media ON public.media_items(media_id);

ALTER TABLE public.media_items ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.get_media_org_id(_media_id uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.org_id FROM public.reports r
  JOIN public.media m ON m.report_id = r.id
  WHERE m.id = _media_id LIMIT 1
$$;

CREATE POLICY "Developers full access to media_items"
  ON public.media_items FOR ALL
  USING (is_developer(auth.uid()))
  WITH CHECK (is_developer(auth.uid()));

CREATE POLICY "Org access to media_items"
  ON public.media_items FOR ALL
  USING (get_media_org_id(media_id) = get_user_org_id(auth.uid()))
  WITH CHECK (get_media_org_id(media_id) = get_user_org_id(auth.uid()));

CREATE POLICY "Assigned tenants can view media_items"
  ON public.media_items FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.media m
    JOIN public.report_tenants rt ON rt.report_id = m.report_id
    WHERE m.id = media_items.media_id
      AND (rt.tenant_user_id = auth.uid()
        OR lower(rt.email) = lower((SELECT email FROM public.profiles WHERE id = auth.uid())))
  ));

-- Backfill from existing media.item_id assignments
INSERT INTO public.media_items (media_id, item_id, auto_classified)
SELECT id, item_id, false FROM public.media
WHERE item_id IS NOT NULL
ON CONFLICT DO NOTHING;
