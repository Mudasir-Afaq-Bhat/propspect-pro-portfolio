-- Add property metadata fields for advanced filtering
ALTER TABLE public.properties 
ADD COLUMN IF NOT EXISTS remote_id text,
ADD COLUMN IF NOT EXISTS uprn text;

-- Create indexes for better filtering performance
CREATE INDEX IF NOT EXISTS idx_properties_remote_id ON public.properties(remote_id) WHERE remote_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_properties_uprn ON public.properties(uprn) WHERE uprn IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_properties_furnishing_status ON public.properties(furnishing_status);
CREATE INDEX IF NOT EXISTS idx_properties_property_type ON public.properties(property_type);

-- Create saved filter segments table
CREATE TABLE IF NOT EXISTS public.property_filter_segments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  filters jsonb NOT NULL DEFAULT '{}',
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

-- Enable RLS on filter segments
ALTER TABLE public.property_filter_segments ENABLE ROW LEVEL SECURITY;

-- RLS policies for filter segments
CREATE POLICY "Users can view their own filter segments"
  ON public.property_filter_segments
  FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Users can create their own filter segments"
  ON public.property_filter_segments
  FOR INSERT
  WITH CHECK (user_id = auth.uid() AND org_id IN (
    SELECT org_id FROM public.profiles WHERE id = auth.uid()
  ));

CREATE POLICY "Users can update their own filter segments"
  ON public.property_filter_segments
  FOR UPDATE
  USING (user_id = auth.uid());

CREATE POLICY "Users can delete their own filter segments"
  ON public.property_filter_segments
  FOR DELETE
  USING (user_id = auth.uid());

-- Add trigger for updated_at
CREATE TRIGGER update_property_filter_segments_updated_at
  BEFORE UPDATE ON public.property_filter_segments
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Add comments
COMMENT ON COLUMN public.properties.remote_id IS 'External system reference ID';
COMMENT ON COLUMN public.properties.uprn IS 'Unique Property Reference Number';
COMMENT ON TABLE public.property_filter_segments IS 'User-saved property filter combinations';