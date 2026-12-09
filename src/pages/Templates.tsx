import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { Database } from '@/integrations/supabase/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TemplateEditor } from '@/components/TemplateEditor';
import { TemplatePreferencesEditor } from '@/components/TemplatePreferencesEditor';
import { TemplatePreview } from '@/components/TemplatePreview';
import { Plus, FileText, Copy, Trash2, LogOut, Palette } from 'lucide-react';
import { TemplatePreferences, DEFAULT_PREFERENCES, TEMPLATE_THEMES, ReportPageType } from '@/types/templatePreferences';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useUserRole } from '@/hooks/useUserRole';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/AppSidebar';

import { NotificationBell } from '@/components/NotificationBell';
import { Logo } from '@/components/Logo';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type ReportType = Database['public']['Enums']['report_type'];

interface Template {
  id: string;
  name: string;
  type: ReportType;
  is_default: boolean | null;
  created_at: string | null;
  json_schema: any;
}

// Design tab component that manages its own preview state
const DesignTab = ({ 
  editingTemplate, 
  onSave 
}: { 
  editingTemplate: Template;
  onSave: (preferences: TemplatePreferences) => Promise<void>;
}) => {
  const [previewPreferences, setPreviewPreferences] = useState<TemplatePreferences>(
    editingTemplate.json_schema?.preferences || DEFAULT_PREFERENCES
  );
  const [activePreviewPage, setActivePreviewPage] = useState<ReportPageType>('cover');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2">
        <TemplatePreferencesEditor
          templateId={editingTemplate.id}
          initialPreferences={editingTemplate.json_schema?.preferences || DEFAULT_PREFERENCES}
          onSave={async (preferences: TemplatePreferences) => {
            setPreviewPreferences(preferences);
            await onSave(preferences);
          }}
          onPreferencesChange={setPreviewPreferences}
          onActivePageChange={setActivePreviewPage}
        />
      </div>
      <div className="lg:col-span-1">
        <div className="sticky top-4">
          <TemplatePreview 
            preferences={previewPreferences}
            templateName={editingTemplate.name}
            activePage={activePreviewPage}
          />
        </div>
      </div>
    </div>
  );
};

const Templates = () => {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const { hasElevatedRole, loading: roleLoading, orgId } = useUserRole();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);

  // Redirect to auth if not logged in
  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate('/auth');
      }
    };
    checkAuth();
  }, [navigate]);
  
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);
  const [activeTab, setActiveTab] = useState('details');
  const [formData, setFormData] = useState<{
    name: string;
    type: ReportType;
  }>({
    name: '',
    type: 'check_in',
  });
  const [templateRooms, setTemplateRooms] = useState<any[]>([]);

  const reportTypes = [
    { value: 'check_in', label: 'Check-In Inspection' },
    { value: 'check_out', label: 'Check-Out Inspection' },
    { value: 'interim', label: 'Interim Inspection' },
    { value: 'snagging', label: 'Snagging Inspection' },
  ];

  useEffect(() => {
    if (roleLoading) return;
    fetchTemplates();
  }, [orgId, roleLoading]);

  const fetchTemplates = async () => {
    try {
      if (!orgId) { setTemplates([]); setLoading(false); return; }
      const { data, error } = await supabase
        .from('templates')
        .select('*')
        .eq('org_id', orgId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setTemplates(data || []);
    } catch (error: any) {
      toast.error('Failed to load templates');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveTemplate = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: profile } = await supabase
        .from('profiles')
        .select('org_id')
        .eq('id', user.id)
        .single();

      if (!profile?.org_id) throw new Error('No organization found');

      const templateSchema = {
        rooms: templateRooms.map(room => ({
          id: room.id,
          name: room.name,
          order: room.order,
          items: room.items.map((item: any) => ({
            id: item.id,
            name: item.name,
            order: item.order
          }))
        })),
        preferences: editingTemplate?.json_schema?.preferences || DEFAULT_PREFERENCES
      };

      if (editingTemplate) {
        const { error } = await supabase
          .from('templates')
          .update({
            name: formData.name,
            type: formData.type,
            json_schema: templateSchema,
          })
          .eq('id', editingTemplate.id);

        if (error) throw error;
        toast.success('Template updated successfully');
      } else {
        const { error } = await supabase
          .from('templates')
          .insert([{
            name: formData.name,
            type: formData.type,
            org_id: profile.org_id,
            json_schema: templateSchema,
          }]);

        if (error) throw error;
        toast.success('Template created successfully');
      }

      setDialogOpen(false);
      setEditingTemplate(null);
      setFormData({ name: '', type: 'check_in' });
      setTemplateRooms([]);
      fetchTemplates();
    } catch (error: any) {
      toast.error(error.message || 'Failed to save template');
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    if (!confirm('Are you sure you want to delete this template?')) return;

    try {
      const { error } = await supabase.from('templates').delete().eq('id', id);
      if (error) throw error;
      
      toast.success('Template deleted');
      fetchTemplates();
    } catch (error: any) {
      toast.error('Failed to delete template');
    }
  };

  const handleDuplicateTemplate = async (template: Template) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: profile } = await supabase
        .from('profiles')
        .select('org_id')
        .eq('id', user.id)
        .single();

      if (!profile?.org_id) throw new Error('No organization found');

      const { error } = await supabase.from('templates').insert([{
        name: `${template.name} (Copy)`,
        type: template.type,
        org_id: profile.org_id,
        json_schema: template.json_schema,
        is_default: false,
      }]);

      if (error) throw error;
      
      toast.success('Template duplicated');
      fetchTemplates();
    } catch (error: any) {
      toast.error('Failed to duplicate template');
    }
  };

  const openEditDialog = (template: Template, tab: string = 'details') => {
    setEditingTemplate(template);
    setFormData({
      name: template.name,
      type: template.type,
    });
    setTemplateRooms(template.json_schema?.rooms || []);
    setActiveTab(tab);
    setDialogOpen(true);
  };

  const openNewDialog = () => {
    setEditingTemplate(null);
    setFormData({ name: '', type: 'check_in' });
    setTemplateRooms([]);
    setActiveTab('details');
    setDialogOpen(true);
  };

  if (loading) {
    return (
      <div className="container mx-auto p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-1/4"></div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-48 bg-muted rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error('Error signing out');
    } else {
      navigate('/');
    }
  };

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-gradient-to-br from-background via-background to-secondary/10">
        <AppSidebar />
        
        <div className="flex-1 flex flex-col">
          {/* Header */}
          <header className="border-b bg-background/80 backdrop-blur-sm sticky top-0 z-50">
            <div className="px-3 sm:px-4 lg:container lg:mx-auto h-14 sm:h-16 flex items-center justify-between">
              <div className="flex items-center gap-2 sm:gap-4">
                <SidebarTrigger />
                <div className="hidden sm:flex items-center cursor-pointer" onClick={() => navigate('/dashboard')}>
                  <Logo className="h-8 sm:h-10" />
                </div>
              </div>
              <div className="flex items-center gap-2 sm:gap-4">
                <NotificationBell />
                <Button variant="ghost" size="sm" onClick={handleSignOut} className="px-2 sm:px-3">
                  <LogOut className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">{t('nav.signOut')}</span>
                </Button>
              </div>
            </div>
          </header>

    <div className="px-3 sm:px-4 lg:container lg:mx-auto py-4 sm:py-6 space-y-4 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold">{t('nav.templates')}</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1">
            Create and manage inspection report templates with custom branding and layouts
          </p>
        </div>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openNewDialog} className="gap-2 w-full sm:w-auto">
              <Plus className="h-4 w-4" />
              New Template
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-4xl w-[95vw] max-h-[90dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editingTemplate ? 'Edit Template' : 'Create New Template'}
              </DialogTitle>
              <DialogDescription>
                {editingTemplate
                  ? 'Update template details, structure, and design preferences'
                  : 'Create a new inspection report template'}
              </DialogDescription>
            </DialogHeader>
            
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="w-full flex sm:grid sm:grid-cols-3 overflow-x-auto justify-start sm:justify-stretch">
                <TabsTrigger value="details" className="flex-shrink-0">Details</TabsTrigger>
                <TabsTrigger value="structure" className="flex-shrink-0">Rooms & Items</TabsTrigger>
                <TabsTrigger value="design" disabled={!editingTemplate} className="flex-shrink-0">
                  Design & Layout
                </TabsTrigger>
              </TabsList>
              
              <TabsContent value="details" className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Template Name</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g., Standard Apartment Check-In"
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="type">Report Type</Label>
                  <Select
                    value={formData.type}
                    onValueChange={(value) => setFormData({ ...formData, type: value as ReportType })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {reportTypes.map((type) => (
                        <SelectItem key={type.value} value={type.value}>
                          {type.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="flex justify-end gap-2 pt-4">
                  <Button variant="outline" onClick={() => setDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={handleSaveTemplate}>
                    {editingTemplate ? 'Update' : 'Create'} Template
                  </Button>
                </div>
              </TabsContent>

              <TabsContent value="structure" className="py-4">
                <TemplateEditor
                  initialRooms={templateRooms}
                  onChange={setTemplateRooms}
                />
                <div className="flex justify-end gap-2 pt-4">
                  <Button variant="outline" onClick={() => setDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={handleSaveTemplate}>
                    {editingTemplate ? 'Update' : 'Create'} Template
                  </Button>
                </div>
              </TabsContent>
              
              <TabsContent value="design" className="py-4">
                {editingTemplate && (
                  <DesignTab
                    editingTemplate={editingTemplate}
                    onSave={async (preferences: TemplatePreferences) => {
                      try {
                        const { error } = await supabase
                          .from('templates')
                          .update({
                            json_schema: {
                              ...editingTemplate.json_schema,
                              preferences
                            }
                          })
                          .eq('id', editingTemplate.id);
                        
                        if (error) throw error;
                        toast.success('Template design saved');
                        
                        // Update editingTemplate to reflect the saved preferences
                        setEditingTemplate({
                          ...editingTemplate,
                          json_schema: {
                            ...editingTemplate.json_schema,
                            preferences
                          }
                        });
                        
                        fetchTemplates();
                      } catch (error: any) {
                        toast.error('Failed to save design');
                      }
                    }}
                  />
                )}
              </TabsContent>
            </Tabs>
          </DialogContent>
        </Dialog>
      </div>

      {templates.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <FileText className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No templates yet</h3>
            <p className="text-muted-foreground mb-4">
              Create your first inspection template to get started
            </p>
            <Button onClick={openNewDialog} className="gap-2">
              <Plus className="h-4 w-4" />
              Create Template
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map((template) => (
            <Card key={template.id} className="hover:shadow-lg transition-shadow">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <FileText className="h-8 w-8 text-primary" />
                  <div className="flex gap-1">
                    {template.json_schema?.preferences && (
                      <Badge variant="outline" className="text-xs">
                        {TEMPLATE_THEMES[template.json_schema.preferences.theme as keyof typeof TEMPLATE_THEMES]?.name || 'Custom'}
                      </Badge>
                    )}
                    {template.is_default && (
                      <Badge variant="secondary">Default</Badge>
                    )}
                  </div>
                </div>
                <CardTitle className="mt-4">{template.name}</CardTitle>
                <CardDescription>
                  {reportTypes.find(t => t.value === template.type)?.label}
                  {template.json_schema?.rooms && (
                    <span className="ml-2">• {template.json_schema.rooms.length} rooms</span>
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  <Button 
                    variant="outline" 
                    size="sm" 
                    className="flex-1"
                    onClick={() => openEditDialog(template, 'details')}
                  >
                    Edit
                  </Button>
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => openEditDialog(template, 'design')}
                    title="Edit design and layout"
                  >
                    <Palette className="h-4 w-4" />
                  </Button>
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => handleDuplicateTemplate(template)}
                    title="Duplicate template"
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => handleDeleteTemplate(template.id)}
                    title="Delete template"
                    className="text-destructive hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default Templates;
