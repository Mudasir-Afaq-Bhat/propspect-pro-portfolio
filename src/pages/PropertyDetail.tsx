import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, Plus, FileText, Eye, Sparkles, Image as ImageIcon, Upload, Pencil, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { AppHeader } from '@/components/AppHeader';
import { Input } from '@/components/ui/input';
import { PropertyUnits } from '@/components/PropertyUnits';
import { TenantLinking } from '@/components/tenant/TenantLinking';
import { TenantDocumentsViewer } from '@/components/tenant/TenantDocumentsViewer';
import { PropertyForm } from '@/components/PropertyForm';
import { useUserRole } from '@/hooks/useUserRole';

interface Property {
  id: string;
  address_line1: string;
  address_line2: string;
  city: string;
  postcode: string;
  property_type: string;
  notes: string;
}

interface Report {
  id: string;
  type: string;
  status: string;
  created_at: string;
  updated_at: string;
}

interface Template {
  id: string;
  name: string;
  type: string;
  json_schema: any;
}

interface Media {
  id: string;
  url: string;
  type: string;
  caption: string;
  created_at: string;
}

interface PropertyUnit {
  id: string;
  unit_number: string;
  unit_name: string | null;
}

const ReportCard = ({ report, propertyId, navigate, showAiUpload = true }: { report: Report; propertyId: string; navigate: (path: string) => void; showAiUpload?: boolean }) => (
  <Card className="hover:shadow-lg transition-shadow">
    <CardHeader>
      <CardTitle className="flex items-center justify-between">
        <span className="capitalize">{report.type.replace(/_/g, ' ')}</span>
        <span className={`text-xs px-2 py-1 rounded ${
          report.status === 'draft' ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-100' :
          report.status === 'in_progress' ? 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100' :
          'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100'
        }`}>
          {report.status}
        </span>
      </CardTitle>
    </CardHeader>
    <CardContent className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Created: {new Date(report.created_at).toLocaleDateString()}
      </p>
      <div className="flex gap-2">
        <Button 
          className="flex-1"
          variant="outline"
          onClick={() => navigate(`/properties/${propertyId}/reports/${report.id}`)}
        >
          <Eye className="h-4 w-4 mr-2" />
          View
        </Button>
        {showAiUpload && (
          <Button 
            className="flex-1"
            onClick={() => navigate(`/ai-bulk-upload?reportId=${report.id}`)}
          >
            <Sparkles className="h-4 w-4 mr-2" />
            AI Upload
          </Button>
        )}
      </div>
    </CardContent>
  </Card>
);

const PropertyDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hasElevatedRole, orgId, isClerk, isAdmin, isAgent, loading: roleLoading } = useUserRole();

  useEffect(() => {
    if (!roleLoading && isClerk && !isAdmin) {
      toast.error('You can only access inspections assigned to you.');
      navigate('/my-schedule', { replace: true });
    }
  }, [roleLoading, isClerk, isAdmin, navigate]);
  const [property, setProperty] = useState<Property | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [units, setUnits] = useState<PropertyUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [reportCategory, setReportCategory] = useState<'inventory' | 'technical'>('inventory');
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<string>('none');
  const [reportReference, setReportReference] = useState<string>('');
  const [media, setMedia] = useState<Media[]>([]);
  const [mediaDialogOpen, setMediaDialogOpen] = useState(false);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [uploading, setUploading] = useState(false);

  const inventoryReports = reports.filter(r => r.type !== 'technical_machinery');
  const technicalReports = reports.filter(r => r.type === 'technical_machinery');

  const inventoryTemplates = templates.filter(t => t.type !== 'technical_machinery');
  const technicalTemplates = templates.filter(t => t.type === 'technical_machinery');

  const openCreateDialog = (category: 'inventory' | 'technical') => {
    setReportCategory(category);
    setSelectedTemplate('none');
    setReportReference('');
    setReportDialogOpen(true);
  };

  useEffect(() => {
    loadPropertyAndReports();
    loadUnits();
    loadTemplates();
    loadMedia();
  }, [id]);

  const loadPropertyAndReports = async () => {
    try {
      const { data: propertyData, error: propertyError } = await supabase
        .from('properties')
        .select('*')
        .eq('id', id)
        .single();

      if (propertyError) throw propertyError;
      setProperty(propertyData);

      const { data: reportsData, error: reportsError } = await supabase
        .from('reports')
        .select('*')
        .eq('property_id', id)
        .order('created_at', { ascending: false });

      if (reportsError) throw reportsError;
      setReports(reportsData || []);
    } catch (error: any) {
      console.error('Error loading data:', error);
      toast.error('Failed to load property details');
    } finally {
      setLoading(false);
    }
  };

  const loadTemplates = async () => {
    try {
      const { data, error } = await supabase
        .from('templates')
        .select('*')
        .order('name');

      if (error) throw error;
      setTemplates(data || []);
    } catch (error: any) {
      console.error('Error loading templates:', error);
    }
  };

  const loadUnits = async () => {
    try {
      const { data, error } = await supabase
        .from('property_units')
        .select('id, unit_number, unit_name')
        .eq('property_id', id)
        .order('unit_number');

      if (error) throw error;
      setUnits(data || []);
    } catch (error: any) {
      console.error('Error loading units:', error);
    }
  };

  const loadMedia = async () => {
    try {
      // Get all reports for this property first
      const { data: propertyReports } = await supabase
        .from('reports')
        .select('id')
        .eq('property_id', id);

      if (!propertyReports || propertyReports.length === 0) {
        setMedia([]);
        return;
      }

      const reportIds = propertyReports.map(r => r.id);

      // Get all media for these reports
      const { data, error } = await supabase
        .from('media')
        .select('*')
        .in('report_id', reportIds)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setMedia(data || []);
    } catch (error: any) {
      console.error('Error loading media:', error);
    }
  };

  const handleManualUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;

    try {
      setUploading(true);
      const files = Array.from(e.target.files);
      const uploadedMedia: Media[] = [];

      for (const file of files) {
        const isImage = file.type.startsWith('image/');
        const isAudio = file.type.startsWith('audio/');
        
        if (!isImage && !isAudio) continue;

        const ext = file.name.split('.').pop();
        const fileName = `${id}/manual_${Date.now()}_${file.name}`;
        
        const { error: uploadError } = await supabase.storage
          .from('property-images')
          .upload(fileName, file);

        if (uploadError) {
          console.error('Upload error:', uploadError);
          continue;
        }

        const { data: { publicUrl } } = supabase.storage
          .from('property-images')
          .getPublicUrl(fileName);

        // Create a dummy report entry if no reports exist
        let reportId = reports[0]?.id;
        if (!reportId) {
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) throw new Error('Not authenticated');

          const { data: profile } = await supabase
            .from('profiles')
            .select('org_id')
            .eq('id', user.id)
            .single();

          if (!profile?.org_id) throw new Error('No organization found');

          const { data: newReport } = await supabase
            .from('reports')
            .insert([{
              property_id: id,
              org_id: profile.org_id,
              type: 'check_in',
              status: 'draft',
              assigned_user_id: user.id,
              created_by: user.id,
            }])
            .select()
            .single();

          if (newReport) {
            reportId = newReport.id;
            await loadPropertyAndReports();
          }
        }

        const { data: mediaRecord, error: mediaError } = await supabase
          .from('media')
          .insert({
            report_id: reportId,
            url: publicUrl,
            type: isImage ? 'image' : 'audio',
            caption: `Manual upload: ${file.name}`
          })
          .select()
          .single();

        if (!mediaError && mediaRecord) {
          uploadedMedia.push(mediaRecord);
        }
      }

      if (uploadedMedia.length > 0) {
        toast.success(`Successfully uploaded ${uploadedMedia.length} file(s)`);
        await loadMedia();
        setUploadDialogOpen(false);
      } else {
        toast.error('No files were uploaded');
      }
    } catch (error: any) {
      console.error('Upload error:', error);
      toast.error(error.message || 'Failed to upload files');
    } finally {
      setUploading(false);
    }
  };

  const handleCreateReport = async () => {
    if (!property) return;
    
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: profile } = await supabase
        .from('profiles')
        .select('org_id')
        .eq('id', user.id)
        .maybeSingle();

      if (!profile?.org_id) {
        toast.error('No organization found');
        return;
      }

      const template = templates.find(t => t.id === selectedTemplate);
      
      const { data: newReport, error: reportError } = await supabase
        .from('reports')
        .insert([{
          property_id: id,
          org_id: profile.org_id,
          type: (reportCategory === 'technical' ? 'technical_machinery' : (template?.type || 'check_in')) as any,
          status: 'draft' as const,
          workflow_state: 'pending' as const,
          reference: reportReference || null,
          assigned_user_id: user.id,
          created_by: user.id,
          template_id: selectedTemplate !== 'none' ? selectedTemplate : null,
        }])
        .select()
        .single();

      if (reportError) throw reportError;

      // Rooms + items are seeded automatically by a DB trigger from the template's json_schema.

      toast.success('Report created successfully');
      setReportDialogOpen(false);
      setSelectedTemplate('none');
      setReportReference('');
      navigate(`/properties/${id}/reports/${newReport.id}`);
    } catch (error: any) {
      console.error('Error creating report:', error);
      toast.error(error.message || 'Failed to create report');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!property) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-lg mb-4">Property not found</p>
          <Button onClick={() => navigate('/properties')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Properties
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-secondary/10">
      <AppHeader />

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="space-y-6">
          {/* Property Header - Compact */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Button variant="ghost" size="sm" onClick={() => navigate('/properties')} className="p-0 h-auto hover:bg-transparent">
                  <ArrowLeft className="h-4 w-4 mr-1" />
                  Properties
                </Button>
              </div>
              <h1 className="text-2xl font-bold">
                {property.address_line1}
                {property.address_line2 && `, ${property.address_line2}`}
              </h1>
              <p className="text-muted-foreground">
                {property.city}{property.postcode && `, ${property.postcode}`}
                {property.property_type && ` • ${property.property_type}`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditDialogOpen(true)}>
                <Pencil className="h-4 w-4 mr-2" />
                Edit Property
              </Button>
            </div>
          </div>

          {/* Reports Section - Tabbed */}
          <Tabs defaultValue="inventory" className="w-full">
            <TabsList className="w-full justify-start">
              <TabsTrigger value="inventory" className="flex-1 sm:flex-none">
                <FileText className="h-4 w-4 mr-2" />
                Inventory Reports ({inventoryReports.length})
              </TabsTrigger>
              <TabsTrigger value="technical" className="flex-1 sm:flex-none">
                <Wrench className="h-4 w-4 mr-2" />
                Technical Reports ({technicalReports.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="inventory">
              <div className="flex justify-end mb-4">
                <Button onClick={() => openCreateDialog('inventory')}>
                  <Plus className="h-4 w-4 mr-2" />
                  New Inventory Report
                </Button>
              </div>
              {inventoryReports.length === 0 ? (
                <Card className="border-2 border-dashed">
                  <CardContent className="flex flex-col items-center justify-center py-12">
                    <FileText className="h-12 w-12 text-muted-foreground mb-4" />
                    <p className="text-lg font-medium mb-2">No inventory reports yet</p>
                    <p className="text-muted-foreground mb-6">Create a check-in or check-out report</p>
                    <Button onClick={() => openCreateDialog('inventory')}>
                      <Plus className="h-4 w-4 mr-2" />
                      Create First Report
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {inventoryReports.map((report) => (
                    <ReportCard key={report.id} report={report} propertyId={id!} navigate={navigate} showAiUpload={!isAgent} />
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="technical">
              <div className="flex justify-end mb-4">
                <Button onClick={() => openCreateDialog('technical')}>
                  <Plus className="h-4 w-4 mr-2" />
                  New Technical Report
                </Button>
              </div>
              {technicalReports.length === 0 ? (
                <Card className="border-2 border-dashed">
                  <CardContent className="flex flex-col items-center justify-center py-12">
                    <Wrench className="h-12 w-12 text-muted-foreground mb-4" />
                    <p className="text-lg font-medium mb-2">No technical reports yet</p>
                    <p className="text-muted-foreground mb-6">Create a technical machinery inspection report</p>
                    <Button onClick={() => openCreateDialog('technical')}>
                      <Plus className="h-4 w-4 mr-2" />
                      Create Technical Report
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {technicalReports.map((report) => (
                    <ReportCard key={report.id} report={report} propertyId={id!} navigate={navigate} showAiUpload={!isAgent} />
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>

          {/* Property Units */}
          <PropertyUnits propertyId={id!} />

          {/* Tenant Linking - Only for managers/owners */}
          {hasElevatedRole && orgId && (
            <TenantLinking propertyId={id!} orgId={orgId} units={units} />
          )}

          {/* Tenant Documents - Visible to inspectors/clerks */}
          <TenantDocumentsViewer propertyId={id!} />

          {/* Property Details - Collapsible at bottom */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Property Details</CardTitle>
                {hasElevatedRole && (
                  <Button variant="outline" size="sm" onClick={() => setEditDialogOpen(true)}>
                    <Pencil className="h-4 w-4 mr-2" />
                    Edit
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <Label className="text-muted-foreground">Address</Label>
                <p className="font-medium">
                  {property.address_line1}
                  {property.address_line2 && `, ${property.address_line2}`}
                </p>
              </div>
              <div>
                <Label className="text-muted-foreground">City</Label>
                <p className="font-medium">{property.city}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Postcode</Label>
                <p className="font-medium">{property.postcode || 'N/A'}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Type</Label>
                <p className="font-medium capitalize">{property.property_type}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Bedrooms</Label>
                <p className="font-medium">{(property as any).bedrooms || 'Not specified'}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Bathrooms</Label>
                <p className="font-medium">{(property as any).bathrooms || 'Not specified'}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Furnishing Status</Label>
                <p className="font-medium capitalize">
                  {(property as any).furnishing_status ? 
                    (property as any).furnishing_status.replace('_', ' ') : 
                    'Not specified'}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>

      {/* Media Gallery Dialog */}
      <Dialog open={mediaDialogOpen} onOpenChange={setMediaDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Property Media</DialogTitle>
            <DialogDescription>
              All images and audio files for this property
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {media.map((item) => (
              <div key={item.id} className="space-y-2">
                <div className="relative aspect-square rounded-lg overflow-hidden bg-muted">
                  {item.type === 'image' ? (
                    <img
                      src={item.url}
                      alt={item.caption || 'Property image'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2">
                      <FileText className="h-12 w-12 text-muted-foreground" />
                      <audio controls className="w-full px-2">
                        <source src={item.url} />
                      </audio>
                    </div>
                  )}
                </div>
                <p className="text-sm text-muted-foreground truncate">{item.caption}</p>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Manual Upload Dialog */}
      <Dialog open={uploadDialogOpen} onOpenChange={setUploadDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload Media</DialogTitle>
            <DialogDescription>
              Upload images or audio files for this property
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="border-2 border-dashed rounded-lg p-8 text-center">
              <Input
                type="file"
                multiple
                accept="image/*,audio/*"
                onChange={handleManualUpload}
                disabled={uploading}
                className="cursor-pointer"
              />
              <p className="text-sm text-muted-foreground mt-2">
                {uploading ? 'Uploading...' : 'Select images or audio files to upload'}
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Create Report Dialog */}
      <Dialog open={reportDialogOpen} onOpenChange={setReportDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reportCategory === 'technical' ? 'Create Technical Report' : 'Create Inventory Report'}
            </DialogTitle>
            <DialogDescription>
              {reportCategory === 'technical' 
                ? 'Create a new technical machinery inspection report'
                : 'Create a new inventory inspection report for this property'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Reference (Optional)</Label>
              <Input 
                placeholder="e.g., INV-2024-001"
                value={reportReference}
                onChange={(e) => setReportReference(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Custom reference number for this inspection
              </p>
            </div>
            <div className="space-y-2">
              <Label>Template (Optional)</Label>
              <Select value={selectedTemplate} onValueChange={setSelectedTemplate}>
                <SelectTrigger>
                  <SelectValue placeholder="Start from scratch or select a template" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Start from scratch</SelectItem>
                  {templates.map((template) => (
                    <SelectItem key={template.id} value={template.id}>
                      {template.name} ({template.type === 'technical_machinery' ? 'Technical' : template.type.replace('_', ' ')})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedTemplate && selectedTemplate !== 'none' && (
                <p className="text-sm text-muted-foreground">
                  This will pre-fill the report with rooms and items from the template
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => {
                  setReportDialogOpen(false);
                  setSelectedTemplate('none');
                  setReportReference('');
                }}
              >
                Cancel
              </Button>
              <Button onClick={handleCreateReport} disabled={loading}>
                {loading ? 'Creating...' : 'Create Report'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Property Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Property</DialogTitle>
            <DialogDescription>
              Update the property details
            </DialogDescription>
          </DialogHeader>
          <PropertyForm
            propertyId={id}
            initialData={property ? {
              address_line1: property.address_line1,
              address_line2: property.address_line2,
              city: property.city,
              postcode: property.postcode,
              property_type: property.property_type,
              notes: property.notes,
              ...(property as any)
            } : undefined}
            onSuccess={() => {
              setEditDialogOpen(false);
              loadPropertyAndReports();
            }}
            onCancel={() => setEditDialogOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PropertyDetail;
