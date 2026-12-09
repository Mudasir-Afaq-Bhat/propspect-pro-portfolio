-- Create a secure view for organizations that hides webhook secrets from non-owners
CREATE OR REPLACE VIEW org_safe_view AS
SELECT 
  id,
  name,
  logo_url,
  brand_colors,
  locale_default,
  created_at,
  updated_at,
  CASE 
    WHEN has_role(auth.uid(), 'owner') THEN n8n_webhook_url
    ELSE NULL
  END AS n8n_webhook_url,
  CASE 
    WHEN has_role(auth.uid(), 'owner') THEN n8n_webhook_secret
    ELSE NULL
  END AS n8n_webhook_secret
FROM organizations;

-- Grant access to authenticated users
GRANT SELECT ON org_safe_view TO authenticated;

-- Add comment explaining the view
COMMENT ON VIEW org_safe_view IS 'Secure view of organizations table that hides webhook secrets from non-owner users';
