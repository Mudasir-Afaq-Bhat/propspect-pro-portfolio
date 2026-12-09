DROP VIEW IF EXISTS public.org_safe_view CASCADE;
CREATE VIEW public.org_safe_view AS
SELECT
  id,
  name,
  logo_url,
  brand_colors,
  locale_default,
  created_at,
  updated_at,
  n8n_webhook_url,
  n8n_webhook_secret,
  n8n_technical_webhook_url,
  n8n_technical_webhook_secret
FROM public.organizations;