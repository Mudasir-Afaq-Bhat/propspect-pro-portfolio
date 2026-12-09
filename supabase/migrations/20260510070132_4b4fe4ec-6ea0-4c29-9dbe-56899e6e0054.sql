UPDATE public.report_items ri
SET item_order = sub.new_order
FROM (
  SELECT id, (ROW_NUMBER() OVER (
    PARTITION BY section_id
    ORDER BY NULLIF(regexp_replace(COALESCE(findings_json->>'item_number',''), '\D', '', 'g'), '')::int NULLS LAST,
    created_at
  ) - 1) AS new_order
  FROM public.report_items
) sub
WHERE ri.id = sub.id;