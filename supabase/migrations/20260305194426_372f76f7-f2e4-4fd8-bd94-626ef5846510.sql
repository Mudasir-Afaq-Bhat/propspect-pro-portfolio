ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS n8n_technical_webhook_url text,
  ADD COLUMN IF NOT EXISTS n8n_technical_webhook_secret text;