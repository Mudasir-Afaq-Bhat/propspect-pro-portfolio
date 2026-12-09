-- Create tenant_properties linking table
CREATE TABLE public.tenant_properties (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_user_id uuid NOT NULL,
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  unit_id uuid REFERENCES public.property_units(id) ON DELETE SET NULL,
  org_id uuid NOT NULL,
  tenancy_start date,
  tenancy_end date,
  is_current boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(tenant_user_id, property_id, unit_id)
);

-- Enable RLS on tenant_properties
ALTER TABLE public.tenant_properties ENABLE ROW LEVEL SECURITY;

-- Create tenant_documents table for uploads
CREATE TABLE public.tenant_documents (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_property_id uuid NOT NULL REFERENCES public.tenant_properties(id) ON DELETE CASCADE,
  report_id uuid REFERENCES public.reports(id) ON DELETE SET NULL,
  org_id uuid NOT NULL,
  file_url text NOT NULL,
  file_name text NOT NULL,
  file_type text,
  document_type text, -- 'id_proof', 'utility_bill', 'photo', 'move_in_photos', etc.
  notes text,
  uploaded_by uuid NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS on tenant_documents
ALTER TABLE public.tenant_documents ENABLE ROW LEVEL SECURITY;

-- Create helper function to check tenant access
CREATE OR REPLACE FUNCTION public.has_tenant_access(_user_id uuid, _property_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM tenant_properties
    WHERE tenant_user_id = _user_id
      AND property_id = _property_id
      AND is_current = true
  )
$$;

-- Create helper function to get tenant's org
CREATE OR REPLACE FUNCTION public.get_tenant_org_id(_user_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT org_id FROM tenant_properties 
  WHERE tenant_user_id = _user_id 
    AND is_current = true 
  LIMIT 1
$$;

-- RLS Policies for tenant_properties

-- Tenants can view their own property links
CREATE POLICY "Tenants can view their own property links"
ON public.tenant_properties
FOR SELECT
USING (tenant_user_id = auth.uid());

-- Managers and owners can manage tenant property links in their org
CREATE POLICY "Managers can manage tenant property links"
ON public.tenant_properties
FOR ALL
USING (
  org_id IN (
    SELECT p.org_id FROM profiles p 
    WHERE p.id = auth.uid() AND has_elevated_role(auth.uid())
  )
);

-- RLS Policies for tenant_documents

-- Tenants can view their own documents
CREATE POLICY "Tenants can view their own documents"
ON public.tenant_documents
FOR SELECT
USING (
  tenant_property_id IN (
    SELECT id FROM tenant_properties 
    WHERE tenant_user_id = auth.uid()
  )
);

-- Tenants can upload documents to their properties
CREATE POLICY "Tenants can upload their own documents"
ON public.tenant_documents
FOR INSERT
WITH CHECK (
  uploaded_by = auth.uid() AND
  tenant_property_id IN (
    SELECT id FROM tenant_properties 
    WHERE tenant_user_id = auth.uid()
  )
);

-- Tenants can delete their own documents
CREATE POLICY "Tenants can delete their own documents"
ON public.tenant_documents
FOR DELETE
USING (
  uploaded_by = auth.uid() AND
  tenant_property_id IN (
    SELECT id FROM tenant_properties 
    WHERE tenant_user_id = auth.uid()
  )
);

-- Managers and owners can manage all tenant documents in their org
CREATE POLICY "Managers can manage tenant documents"
ON public.tenant_documents
FOR ALL
USING (
  org_id IN (
    SELECT p.org_id FROM profiles p 
    WHERE p.id = auth.uid() AND has_elevated_role(auth.uid())
  )
);

-- Add tenant access policy to reports table for viewing finalized reports
CREATE POLICY "Tenants can view finalized reports for their properties"
ON public.reports
FOR SELECT
USING (
  status = 'finalized' AND
  has_tenant_access(auth.uid(), property_id)
);

-- Add tenant access policy to properties table for viewing their linked properties
CREATE POLICY "Tenants can view their linked properties"
ON public.properties
FOR SELECT
USING (
  has_tenant_access(auth.uid(), id)
);

-- Add tenant access policy to property_units table
CREATE POLICY "Tenants can view their linked units"
ON public.property_units
FOR SELECT
USING (
  has_tenant_access(auth.uid(), property_id)
);

-- Add tenant access policy to report_sections
CREATE POLICY "Tenants can view sections of their finalized reports"
ON public.report_sections
FOR SELECT
USING (
  report_id IN (
    SELECT r.id FROM reports r
    WHERE r.status = 'finalized' AND has_tenant_access(auth.uid(), r.property_id)
  )
);

-- Add tenant access policy to signatures (read-only)
CREATE POLICY "Tenants can view signatures on their reports"
ON public.signatures
FOR SELECT
USING (
  report_id IN (
    SELECT r.id FROM reports r
    WHERE r.status = 'finalized' AND has_tenant_access(auth.uid(), r.property_id)
  )
);

-- Create storage bucket for tenant documents
INSERT INTO storage.buckets (id, name, public)
VALUES ('tenant-documents', 'tenant-documents', false)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for tenant-documents bucket

-- Tenants can upload to their own folder
CREATE POLICY "Tenants can upload their documents"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'tenant-documents' AND
  auth.uid()::text = (storage.foldername(name))[1]
);

-- Tenants can view their own documents
CREATE POLICY "Tenants can view their stored documents"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'tenant-documents' AND
  auth.uid()::text = (storage.foldername(name))[1]
);

-- Tenants can delete their own documents
CREATE POLICY "Tenants can delete their stored documents"
ON storage.objects
FOR DELETE
USING (
  bucket_id = 'tenant-documents' AND
  auth.uid()::text = (storage.foldername(name))[1]
);

-- Managers can view all tenant documents in their org's folder
CREATE POLICY "Managers can view tenant documents"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'tenant-documents' AND
  has_elevated_role(auth.uid())
);

-- Create updated_at trigger for tenant_properties
CREATE TRIGGER update_tenant_properties_updated_at
BEFORE UPDATE ON public.tenant_properties
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();