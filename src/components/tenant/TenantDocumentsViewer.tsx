import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FileText, ExternalLink, User, Calendar, Download } from 'lucide-react';
import { format } from 'date-fns';

interface TenantDocument {
  id: string;
  file_url: string;
  file_name: string;
  file_type: string | null;
  document_type: string | null;
  notes: string | null;
  created_at: string | null;
  uploaded_by: string;
  tenant_property_id: string;
  tenant_property?: {
    tenant_user_id: string;
    property_id: string;
    profile?: {
      name: string;
      surname: string | null;
      email: string;
    };
  };
}

interface TenantDocumentsViewerProps {
  propertyId: string;
}

const documentTypeLabels: Record<string, string> = {
  id_proof: 'ID Proof',
  utility_bill: 'Utility Bill',
  bank_statement: 'Bank Statement',
  employment_letter: 'Employment Letter',
  reference_letter: 'Reference Letter',
  other: 'Other',
};

export const TenantDocumentsViewer = ({ propertyId }: TenantDocumentsViewerProps) => {
  const [documents, setDocuments] = useState<TenantDocument[]>([]);
  const [loading, setLoading] = useState(true);

  const loadDocuments = useCallback(async () => {
    try {
      // First get tenant_properties for this property
      const { data: tenantProps, error: tpError } = await supabase
        .from('tenant_properties')
        .select('id, tenant_user_id, property_id')
        .eq('property_id', propertyId);

      if (tpError) throw tpError;
      if (!tenantProps || tenantProps.length === 0) {
        setDocuments([]);
        setLoading(false);
        return;
      }

      const tenantPropIds = tenantProps.map(tp => tp.id);
      const tenantUserIds = tenantProps.map(tp => tp.tenant_user_id);

      // Get documents for these tenant properties
      const { data: docs, error: docsError } = await supabase
        .from('tenant_documents')
        .select('*')
        .in('tenant_property_id', tenantPropIds)
        .order('created_at', { ascending: false });

      if (docsError) throw docsError;

      // Get tenant profiles for display
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, name, surname, email')
        .in('id', tenantUserIds);

      // Combine data
      const enrichedDocs = (docs || []).map(doc => {
        const tenantProp = tenantProps.find(tp => tp.id === doc.tenant_property_id);
        const profile = profiles?.find(p => p.id === tenantProp?.tenant_user_id);
        return {
          ...doc,
          tenant_property: tenantProp ? {
            ...tenantProp,
            profile: profile || undefined,
          } : undefined,
        };
      });

      setDocuments(enrichedDocs);
    } catch (error) {
      console.error('Error loading tenant documents:', error);
    } finally {
      setLoading(false);
    }
  }, [propertyId]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Tenant Documents
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="h-5 w-5" />
          Tenant Documents
          {documents.length > 0 && (
            <Badge variant="secondary" className="ml-2">
              {documents.length}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {documents.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">
            No documents uploaded by tenants yet.
          </p>
        ) : (
          <div className="space-y-3">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="flex items-start justify-between p-3 border rounded-lg bg-card hover:bg-accent/50 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-medium truncate">{doc.file_name}</p>
                    {doc.document_type && (
                      <Badge variant="outline" className="text-xs">
                        {documentTypeLabels[doc.document_type] || doc.document_type}
                      </Badge>
                    )}
                  </div>
                  
                  <div className="flex items-center gap-4 mt-1 text-sm text-muted-foreground">
                    {doc.tenant_property?.profile && (
                      <span className="flex items-center gap-1">
                        <User className="h-3 w-3" />
                        {doc.tenant_property.profile.name}
                        {doc.tenant_property.profile.surname && ` ${doc.tenant_property.profile.surname}`}
                      </span>
                    )}
                    {doc.created_at && (
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {format(new Date(doc.created_at), 'dd MMM yyyy')}
                      </span>
                    )}
                  </div>
                  
                  {doc.notes && (
                    <p className="text-sm text-muted-foreground mt-1 italic">
                      {doc.notes}
                    </p>
                  )}
                </div>
                
                <div className="flex gap-2 ml-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => window.open(doc.file_url, '_blank')}
                  >
                    <ExternalLink className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    asChild
                  >
                    <a href={doc.file_url} download={doc.file_name}>
                      <Download className="h-4 w-4" />
                    </a>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
