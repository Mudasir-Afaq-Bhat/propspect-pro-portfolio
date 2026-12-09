ALTER TABLE public.report_items ADD COLUMN IF NOT EXISTS item_order integer NOT NULL DEFAULT 0;

WITH ordered AS (
  SELECT id, row_number() OVER (PARTITION BY section_id ORDER BY created_at) - 1 AS rn
  FROM public.report_items
)
UPDATE public.report_items ri
SET item_order = ordered.rn
FROM ordered
WHERE ri.id = ordered.id;

CREATE INDEX IF NOT EXISTS report_items_section_order_idx ON public.report_items(section_id, item_order);