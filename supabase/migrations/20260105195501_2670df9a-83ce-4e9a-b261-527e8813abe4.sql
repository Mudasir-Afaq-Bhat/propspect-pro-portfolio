-- Create route matrix cache table for caching Google Routes API results
CREATE TABLE IF NOT EXISTS public.route_matrix_cache (
  cache_id text PRIMARY KEY,
  org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  elements jsonb NOT NULL,
  source text NOT NULL DEFAULT 'haversine',
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

-- Index for expiration cleanup
CREATE INDEX IF NOT EXISTS idx_route_matrix_cache_expires 
ON public.route_matrix_cache(expires_at);

-- Index for org lookup
CREATE INDEX IF NOT EXISTS idx_route_matrix_cache_org 
ON public.route_matrix_cache(org_id);

-- Enable RLS but allow service role full access
ALTER TABLE public.route_matrix_cache ENABLE ROW LEVEL SECURITY;

-- Service role uses service_role key which bypasses RLS
-- For completeness, add a restrictive policy (no user access needed)
CREATE POLICY "No direct user access to cache"
ON public.route_matrix_cache
FOR ALL
USING (false);