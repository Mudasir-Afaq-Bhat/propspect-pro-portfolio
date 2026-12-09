import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Upload, FileText, Trash2, Download, Loader2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';

interface TenantProperty {
  id: string;
  property_id: string;
  property: {
    address_line1: string;
    city: string;
  };
}

interface TenantDocument {
  id: string;
  tenant_property_id: string;
  file_url: string;
  file_name: string;
  file_type: string | null;
  document_type: string | null;
  notes: string | null;
  created_at: string;
}

interface TenantDocumentUploadProps {
  tenantProperties: TenantProperty[];
}

const DOCUMENT_TYPES = [
  { value: 'id_proof', label: 'ID / Passport' },
  { value: 'utility_bill', label: 'Utility Bill' },
  { value: 'bank_statement', label: 'Bank Statement' },
  { value: 'employment_letter', label: 'Employment Letter' },
  { value: 'move_in_photos', label: 'Move-in Photos' },
  { value: 'move_out_photos', label: 'Move-out Photos' },
  { value: 'inventory_signed', label: 'Signed Inventory' },
  { value: 'other', label: 'Other' },
];

export const TenantDocumentUpload = ({ tenantProperties }: TenantDocumentUploadProps) => {
  const [documents, setDocuments] = useState<TenantDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [selectedProperty, setSelectedProperty] = useState<string>(
    tenantProperties[0]?.id || ''
  );
  const [documentType, setDocumentType] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const loadDocuments = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('tenant_documents')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setDocuments(data || []);
    } catch (error) {
      console.error('Error loading documents:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Check file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        toast.error('File size must be less than 10MB');
        return;
      }
      setSelectedFile(file);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile || !selectedProperty || !documentType) {
      toast.error('Please select a property, document type, and file');
      return;
    }

    setUploading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      // Get the tenant property to find org_id
      const tenantProp = tenantProperties.find(p => p.id === selectedProperty);
      if (!tenantProp) throw new Error('Property not found');

      // Create unique file path
      const fileExt = selectedFile.name.split('.').pop();
      const fileName = `${user.id}/${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;

      // Upload file to storage
      const { error: uploadError } = await supabase.storage
        .from('tenant-documents')
        .upload(fileName, selectedFile);

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: urlData } = supabase.storage
        .from('tenant-documents')
        .getPublicUrl(fileName);

      // Get org_id from the property
      const { data: propData } = await supabase
        .from('properties')
        .select('org_id')
        .eq('id', tenantProp.property_id)
        .single();

      if (!propData?.org_id) throw new Error('Could not find organization');

      // Insert document record
      const { error: insertError } = await supabase
        .from('tenant_documents')
        .insert({
          tenant_property_id: selectedProperty,
          org_id: propData.org_id,
          file_url: urlData.publicUrl,
          file_name: selectedFile.name,
          file_type: selectedFile.type,
          document_type: documentType,
          notes: notes || null,
          uploaded_by: user.id,
        });

      if (insertError) throw insertError;

      toast.success('Document uploaded successfully');
      
      // Reset form
      setSelectedFile(null);
      setDocumentType('');
      setNotes('');
      const fileInput = document.getElementById('file-upload') as HTMLInputElement;
      if (fileInput) fileInput.value = '';
      
      // Reload documents
      loadDocuments();
    } catch (error: any) {
      console.error('Upload error:', error);
      toast.error(error.message || 'Failed to upload document');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (doc: TenantDocument) => {
    if (!confirm('Are you sure you want to delete this document?')) return;

    try {
      // Extract file path from URL
      const urlParts = doc.file_url.split('/');
      const filePath = urlParts.slice(-2).join('/');

      // Delete from storage
      await supabase.storage
        .from('tenant-documents')
        .remove([filePath]);

      // Delete record
      const { error } = await supabase
        .from('tenant_documents')
        .delete()
        .eq('id', doc.id);

      if (error) throw error;

      toast.success('Document deleted');
      loadDocuments();
    } catch (error: any) {
      console.error('Delete error:', error);
      toast.error('Failed to delete document');
    }
  };

  const getDocumentTypeLabel = (type: string | null) => {
    if (!type) return 'Unknown';
    const docType = DOCUMENT_TYPES.find(dt => dt.value === type);
    return docType?.label || type;
  };

  const getPropertyLabel = (tenantPropertyId: string) => {
    const prop = tenantProperties.find(p => p.id === tenantPropertyId);
    return prop ? `${prop.property.address_line1}, ${prop.property.city}` : 'Unknown Property';
  };

  return (
    <div className="space-y-6">
      {/* Upload Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5" />
            Upload Document
          </CardTitle>
          <CardDescription>
            Upload documents related to your tenancy (ID, utility bills, photos, etc.)
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="property-select">Property</Label>
              <Select value={selectedProperty} onValueChange={setSelectedProperty}>
                <SelectTrigger id="property-select">
                  <SelectValue placeholder="Select property" />
                </SelectTrigger>
                <SelectContent>
                  {tenantProperties.map((tp) => (
                    <SelectItem key={tp.id} value={tp.id}>
                      {tp.property.address_line1}, {tp.property.city}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="doc-type">Document Type</Label>
              <Select value={documentType} onValueChange={setDocumentType}>
                <SelectTrigger id="doc-type">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  {DOCUMENT_TYPES.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="file-upload">File</Label>
            <Input
              id="file-upload"
              type="file"
              accept="image/*,.pdf,.doc,.docx"
              onChange={handleFileSelect}
              className="cursor-pointer"
            />
            <p className="text-xs text-muted-foreground">
              Accepted formats: Images, PDF, Word documents. Max size: 10MB
            </p>
          </div>

          {selectedFile && (
            <div className="flex items-center gap-2 p-2 bg-secondary rounded">
              <FileText className="h-4 w-4" />
              <span className="text-sm">{selectedFile.name}</span>
              <span className="text-xs text-muted-foreground">
                ({(selectedFile.size / 1024).toFixed(1)} KB)
              </span>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="notes">Notes (optional)</Label>
            <Textarea
              id="notes"
              placeholder="Add any notes about this document..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
            />
          </div>

          <Button 
            onClick={handleUpload} 
            disabled={uploading || !selectedFile || !selectedProperty || !documentType}
            className="w-full md:w-auto"
          >
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Uploading...
              </>
            ) : (
              <>
                <Upload className="h-4 w-4 mr-2" />
                Upload Document
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Documents List */}
      <Card>
        <CardHeader>
          <CardTitle>My Documents</CardTitle>
          <CardDescription>
            Documents you have uploaded
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : documents.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <AlertCircle className="h-10 w-10 mx-auto mb-3 opacity-50" />
              <p>No documents uploaded yet</p>
            </div>
          ) : (
            <div className="divide-y">
              {documents.map((doc) => (
                <div key={doc.id} className="py-4 flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-primary shrink-0" />
                      <span className="font-medium truncate">{doc.file_name}</span>
                    </div>
                    <div className="text-sm text-muted-foreground mt-1 space-y-0.5">
                      <p>{getPropertyLabel(doc.tenant_property_id)}</p>
                      <p>
                        <span className="inline-block px-1.5 py-0.5 bg-secondary rounded text-xs">
                          {getDocumentTypeLabel(doc.document_type)}
                        </span>
                        <span className="ml-2">
                          {format(new Date(doc.created_at), 'PP')}
                        </span>
                      </p>
                      {doc.notes && (
                        <p className="text-xs italic">{doc.notes}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      asChild
                    >
                      <a href={doc.file_url} target="_blank" rel="noopener noreferrer">
                        <Download className="h-4 w-4" />
                      </a>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDelete(doc)}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
