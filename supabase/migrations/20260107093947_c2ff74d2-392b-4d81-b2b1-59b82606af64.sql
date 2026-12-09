-- Create geocode_cache table for caching geocoding results
CREATE TABLE public.geocode_cache (
  address_hash TEXT PRIMARY KEY,
  normalized_address TEXT NOT NULL,
  latitude NUMERIC NOT NULL,
  longitude NUMERIC NOT NULL,
  provider TEXT NOT NULL DEFAULT 'mapbox',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);

-- Enable RLS
ALTER TABLE public.geocode_cache ENABLE ROW LEVEL SECURITY;

-- Cache should be accessible by the service role only (via edge functions)
CREATE POLICY "No direct user access to geocode cache"
ON public.geocode_cache
FOR ALL
USING (false);

-- Add index for cache expiry cleanup
CREATE INDEX idx_geocode_cache_expires_at ON public.geocode_cache(expires_at);