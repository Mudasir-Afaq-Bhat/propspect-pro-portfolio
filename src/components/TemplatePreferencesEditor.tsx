import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { 
  TemplatePreferences, 
  TemplateTheme, 
  TEMPLATE_THEMES, 
  DEFAULT_PREFERENCES,
  applyTheme,
  FontFamily 
} from '@/types/templatePreferences';
import { Check, Palette, Layout, FileText, Image, Upload, ListChecks, ClipboardList, Pencil } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { CoverPageEditor } from '@/components/CoverPageEditor';
import { CoverPageLayout, PageLayout, ReportPageType } from '@/types/templatePreferences';

interface TemplatePreferencesEditorProps {
  templateId: string;
  initialPreferences?: TemplatePreferences | null;
  onSave: (preferences: TemplatePreferences) => void;
  onPreferencesChange?: (preferences: TemplatePreferences) => void;
  onActivePageChange?: (page: ReportPageType) => void;
}

export const TemplatePreferencesEditor = ({ 
  templateId,
  initialPreferences, 
  onSave,
  onPreferencesChange,
  onActivePageChange
}: TemplatePreferencesEditorProps) => {
  const [preferences, setPreferences] = useState<TemplatePreferences>(
    initialPreferences || DEFAULT_PREFERENCES
  );
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (initialPreferences) {
      setPreferences(initialPreferences);
    }
  }, [initialPreferences]);

  // Notify parent of preference changes for live preview
  useEffect(() => {
    onPreferencesChange?.(preferences);
  }, [preferences, onPreferencesChange]);

  const handleThemeSelect = (theme: TemplateTheme) => {
    const newPreferences = applyTheme(theme, {
      branding: { 
        ...preferences.branding,
        logoUrl: preferences.branding.logoUrl,
        companyName: preferences.branding.companyName
      }
    });
    setPreferences(newPreferences);
  };

  const handleLogoUpload = async () => {
    if (!logoFile) return;
    
    setUploading(true);
    try {
      const fileExt = logoFile.name.split('.').pop();
      const fileName = `${templateId}-logo-${Date.now()}.${fileExt}`;
      const filePath = `logos/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('templates')
        .upload(filePath, logoFile);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('templates')
        .getPublicUrl(filePath);

      setPreferences(prev => ({
        ...prev,
        branding: { ...prev.branding, logoUrl: publicUrl }
      }));
      
      toast.success('Logo uploaded successfully');
    } catch (error: any) {
      toast.error('Failed to upload logo');
      console.error(error);
    } finally {
      setUploading(false);
      setLogoFile(null);
    }
  };

  const updateBranding = (key: keyof typeof preferences.branding, value: any) => {
    setPreferences(prev => ({
      ...prev,
      branding: { ...prev.branding, [key]: value }
    }));
  };

  const updateLayout = (key: keyof typeof preferences.layout, value: any) => {
    setPreferences(prev => ({
      ...prev,
      layout: { ...prev.layout, [key]: value }
    }));
  };

  const updateContent = (key: keyof typeof preferences.content, value: any) => {
    setPreferences(prev => ({
      ...prev,
      content: { ...prev.content, [key]: value }
    }));
  };

  return (
    <div className="space-y-6">
      {/* Theme Selection */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-5 w-5" />
            Choose a Theme
          </CardTitle>
          <CardDescription>
            Select a base theme then customize it to match your brand
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {(Object.keys(TEMPLATE_THEMES) as TemplateTheme[]).map((theme) => (
              <button
                key={theme}
                onClick={() => handleThemeSelect(theme)}
                className={`relative p-4 rounded-lg border-2 transition-all text-left ${
                  preferences.theme === theme 
                    ? 'border-primary bg-primary/5' 
                    : 'border-border hover:border-primary/50'
                }`}
              >
                {preferences.theme === theme && (
                  <div className="absolute top-2 right-2">
                    <Check className="h-4 w-4 text-primary" />
                  </div>
                )}
                <div className="font-medium text-sm">{TEMPLATE_THEMES[theme].name}</div>
                <div className="text-xs text-muted-foreground mt-1 line-clamp-2">
                  {TEMPLATE_THEMES[theme].description}
                </div>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="branding" className="w-full">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="branding" className="gap-1 text-xs sm:text-sm">
            <Palette className="h-4 w-4" />
            <span className="hidden sm:inline">Branding</span>
          </TabsTrigger>
          <TabsTrigger value="cover" className="gap-1 text-xs sm:text-sm">
            <Pencil className="h-4 w-4" />
            <span className="hidden sm:inline">Pages</span>
          </TabsTrigger>
          <TabsTrigger value="layout" className="gap-1 text-xs sm:text-sm">
            <Layout className="h-4 w-4" />
            <span className="hidden sm:inline">Layout</span>
          </TabsTrigger>
          <TabsTrigger value="content" className="gap-1 text-xs sm:text-sm">
            <FileText className="h-4 w-4" />
            <span className="hidden sm:inline">Content</span>
          </TabsTrigger>
          <TabsTrigger value="sections" className="gap-1 text-xs sm:text-sm">
            <ListChecks className="h-4 w-4" />
            <span className="hidden sm:inline">Sections</span>
          </TabsTrigger>
        </TabsList>

        {/* Branding Tab */}
        <TabsContent value="branding" className="space-y-4 mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Company Logo</CardTitle>
              <CardDescription>Upload your company logo for the cover page</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {preferences.branding.logoUrl && (
                <div className="flex items-center gap-4">
                  <img 
                    src={preferences.branding.logoUrl} 
                    alt="Company logo" 
                    className="h-16 w-auto object-contain border rounded p-2 bg-white"
                  />
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => updateBranding('logoUrl', undefined)}
                  >
                    Remove
                  </Button>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
                  className="flex-1"
                />
                <Button 
                  onClick={handleLogoUpload} 
                  disabled={!logoFile || uploading}
                  size="sm"
                >
                  <Upload className="h-4 w-4 mr-2" />
                  {uploading ? 'Uploading...' : 'Upload'}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Logo Size</CardTitle>
              <CardDescription>Adjust the logo height on the report (40–200px)</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                <Label>Logo Height: {preferences.branding.logoHeight || 60}px</Label>
                <Slider
                  value={[preferences.branding.logoHeight || 60]}
                  onValueChange={([v]) => updateBranding('logoHeight', v)}
                  min={40}
                  max={200}
                  step={5}
                  className="w-full"
                />
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>40px (Small)</span>
                  <span>200px (Large)</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Company Details</CardTitle>
              <CardDescription>This information appears on report headers</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Company Name</Label>
                <Input
                  value={preferences.branding.companyName || ''}
                  onChange={(e) => updateBranding('companyName', e.target.value)}
                  placeholder="Your Company Name"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Phone</Label>
                  <Input
                    value={preferences.branding.companyPhone || ''}
                    onChange={(e) => updateBranding('companyPhone', e.target.value)}
                    placeholder="+44 20 1234 5678"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input
                    value={preferences.branding.companyEmail || ''}
                    onChange={(e) => updateBranding('companyEmail', e.target.value)}
                    placeholder="info@company.com"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Website</Label>
                <Input
                  value={preferences.branding.companyWebsite || ''}
                  onChange={(e) => updateBranding('companyWebsite', e.target.value)}
                  placeholder="www.company.com"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Colors</CardTitle>
              <CardDescription>
                Customize the report color scheme (HSL format)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label>Primary</Label>
                  <div className="flex items-center gap-2">
                    <div 
                      className="w-8 h-8 rounded border shrink-0"
                      style={{ backgroundColor: `hsl(${preferences.branding.primaryColor})` }}
                    />
                    <Input
                      value={preferences.branding.primaryColor}
                      onChange={(e) => updateBranding('primaryColor', e.target.value)}
                      placeholder="222 47% 11%"
                      className="text-xs"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Secondary</Label>
                  <div className="flex items-center gap-2">
                    <div 
                      className="w-8 h-8 rounded border shrink-0"
                      style={{ backgroundColor: `hsl(${preferences.branding.secondaryColor})` }}
                    />
                    <Input
                      value={preferences.branding.secondaryColor}
                      onChange={(e) => updateBranding('secondaryColor', e.target.value)}
                      placeholder="0 0% 98%"
                      className="text-xs"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Accent</Label>
                  <div className="flex items-center gap-2">
                    <div 
                      className="w-8 h-8 rounded border shrink-0"
                      style={{ backgroundColor: `hsl(${preferences.branding.accentColor})` }}
                    />
                    <Input
                      value={preferences.branding.accentColor}
                      onChange={(e) => updateBranding('accentColor', e.target.value)}
                      placeholder="217 91% 60%"
                      className="text-xs"
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Font</CardTitle>
            </CardHeader>
            <CardContent>
              <Select
                value={preferences.branding.fontFamily}
                onValueChange={(v) => updateBranding('fontFamily', v as FontFamily)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="helvetica">Helvetica (Clean, Modern)</SelectItem>
                  <SelectItem value="arial">Arial (Standard)</SelectItem>
                  <SelectItem value="times">Times New Roman (Classic)</SelectItem>
                  <SelectItem value="georgia">Georgia (Elegant)</SelectItem>
                  <SelectItem value="roboto">Roboto (Contemporary)</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button onClick={() => onSave(preferences)}>Save Branding</Button>
          </div>
        </TabsContent>

        {/* Cover Page Editor Tab */}
        <TabsContent value="cover" className="space-y-4 mt-4">
          <CoverPageEditor
            preferences={preferences}
            onLayoutChange={(coverLayout: CoverPageLayout) => {
              setPreferences(prev => ({
                ...prev,
                layout: { ...prev.layout, coverPageLayout: coverLayout }
              }));
            }}
            onPageLayoutChange={(pageType: ReportPageType, pageLayout: PageLayout) => {
              setPreferences(prev => ({
                ...prev,
                layout: {
                  ...prev.layout,
                  pageLayouts: {
                    ...prev.layout.pageLayouts,
                    [pageType]: pageLayout,
                  }
                }
              }));
            }}
            onActivePageChange={onActivePageChange}
            onPreferencesChange={(newPrefs) => setPreferences(newPrefs)}
          />
          <div className="flex justify-end">
            <Button onClick={() => onSave(preferences)}>Save Page Layouts</Button>
          </div>
        </TabsContent>

        {/* Layout Tab */}
        <TabsContent value="layout" className="space-y-4 mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Page Settings</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Page Size</Label>
                  <Select
                    value={preferences.layout.pageSize}
                    onValueChange={(v) => updateLayout('pageSize', v)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="A4">A4 (210 × 297 mm)</SelectItem>
                      <SelectItem value="letter">US Letter (8.5 × 11 in)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Orientation</Label>
                  <Select
                    value={preferences.layout.orientation}
                    onValueChange={(v) => updateLayout('orientation', v)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="portrait">Portrait</SelectItem>
                      <SelectItem value="landscape">Landscape</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Page Margins (mm)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-4 gap-4">
                {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
                  <div key={side} className="space-y-2">
                    <Label className="capitalize">{side}</Label>
                    <Input
                      type="number"
                      min={5}
                      max={50}
                      value={preferences.layout.margins[side]}
                      onChange={(e) => updateLayout('margins', {
                        ...preferences.layout.margins,
                        [side]: parseInt(e.target.value) || 20
                      })}
                    />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Header & Footer</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label>Page Numbers</Label>
                  <p className="text-sm text-muted-foreground">
                    Show page numbers in footer (e.g., Page 1 of 96)
                  </p>
                </div>
                <Switch
                  checked={preferences.layout.showPageNumbers}
                  onCheckedChange={(v) => updateLayout('showPageNumbers', v)}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label>Tenant Initials Space</Label>
                  <p className="text-sm text-muted-foreground">
                    Include space for tenant initials on each page
                  </p>
                </div>
                <Switch
                  checked={preferences.layout.showTenantInitials}
                  onCheckedChange={(v) => updateLayout('showTenantInitials', v)}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Report Structure</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label>Cover Page</Label>
                  <p className="text-sm text-muted-foreground">
                    Professional cover with logo and property details
                  </p>
                </div>
                <Switch
                  checked={preferences.layout.includeCoverPage}
                  onCheckedChange={(v) => updateLayout('includeCoverPage', v)}
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <Label>Table of Contents</Label>
                  <p className="text-sm text-muted-foreground">
                    Clickable navigation with page numbers
                  </p>
                </div>
                <Switch
                  checked={preferences.layout.includeTableOfContents}
                  onCheckedChange={(v) => updateLayout('includeTableOfContents', v)}
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <Label>Executive Summary</Label>
                  <p className="text-sm text-muted-foreground">
                    Overview of conditions and key findings
                  </p>
                </div>
                <Switch
                  checked={preferences.layout.includeExecutiveSummary}
                  onCheckedChange={(v) => updateLayout('includeExecutiveSummary', v)}
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <Label>Signature Page</Label>
                  <p className="text-sm text-muted-foreground">
                    Signature blocks for tenant and clerk
                  </p>
                </div>
                <Switch
                  checked={preferences.layout.includeSignaturePage}
                  onCheckedChange={(v) => updateLayout('includeSignaturePage', v)}
                />
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button onClick={() => onSave(preferences)}>Save Layout</Button>
          </div>
        </TabsContent>

        {/* Content Tab */}
        <TabsContent value="content" className="space-y-4 mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Image className="h-5 w-5" />
                Image Settings
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Images Per Page: {preferences.content.imagesPerPage}</Label>
                <Slider
                  value={[preferences.content.imagesPerPage]}
                  onValueChange={([v]) => updateContent('imagesPerPage', v)}
                  min={1}
                  max={6}
                  step={1}
                  className="w-full"
                />
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>1 (Large)</span>
                  <span>6 (Grid)</span>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Image Size</Label>
                <Select
                  value={preferences.content.imageSize}
                  onValueChange={(v) => updateContent('imageSize', v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="small">Small (Compact view)</SelectItem>
                    <SelectItem value="medium">Medium (Balanced)</SelectItem>
                    <SelectItem value="large">Large (Maximum detail)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Group Images By</Label>
                <Select
                  value={preferences.content.groupImagesBy}
                  onValueChange={(v) => updateContent('groupImagesBy', v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="room">By Room (after each room section)</SelectItem>
                    <SelectItem value="item">By Item (inline with items)</SelectItem>
                    <SelectItem value="end">At End (image schedule)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <Separator />

              <div className="flex items-center justify-between">
                <div>
                  <Label>Image Captions</Label>
                  <p className="text-sm text-muted-foreground">Show description under images</p>
                </div>
                <Switch
                  checked={preferences.content.showImageCaptions}
                  onCheckedChange={(v) => updateContent('showImageCaptions', v)}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label>Image Timestamps</Label>
                  <p className="text-sm text-muted-foreground">Show date/time when photo was taken</p>
                </div>
                <Switch
                  checked={preferences.content.showImageTimestamps}
                  onCheckedChange={(v) => updateContent('showImageTimestamps', v)}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Item Display</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label>Item Reference Numbers</Label>
                  <p className="text-sm text-muted-foreground">Show refs like 7.1, 7.2 for items</p>
                </div>
                <Switch
                  checked={preferences.content.showItemReferences}
                  onCheckedChange={(v) => updateContent('showItemReferences', v)}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label>Condition Badges</Label>
                  <p className="text-sm text-muted-foreground">Show colored condition labels</p>
                </div>
                <Switch
                  checked={preferences.content.showConditionBadges}
                  onCheckedChange={(v) => updateContent('showConditionBadges', v)}
                />
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button onClick={() => onSave(preferences)}>Save Content Settings</Button>
          </div>
        </TabsContent>

        {/* Sections Tab */}
        <TabsContent value="sections" className="space-y-4 mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ClipboardList className="h-5 w-5" />
                Checklist Section
              </CardTitle>
              <CardDescription>
                Include a checklist table at the start of the report
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label>Include Checklist</Label>
                  <p className="text-sm text-muted-foreground">
                    Table with smoking, pets, alarms, etc.
                  </p>
                </div>
                <Switch
                  checked={preferences.content.includeChecklist}
                  onCheckedChange={(v) => updateContent('includeChecklist', v)}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Additional Sections</CardTitle>
              <CardDescription>Choose which sections to include in the report</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label>Keys Section</Label>
                  <p className="text-sm text-muted-foreground">List of keys with descriptions</p>
                </div>
                <Switch
                  checked={preferences.content.includeKeys}
                  onCheckedChange={(v) => updateContent('includeKeys', v)}
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <Label>Meters Section</Label>
                  <p className="text-sm text-muted-foreground">Meter readings with photos</p>
                </div>
                <Switch
                  checked={preferences.content.includeMeters}
                  onCheckedChange={(v) => updateContent('includeMeters', v)}
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <Label>Declaration Page</Label>
                  <p className="text-sm text-muted-foreground">Legal disclaimer and acknowledgment</p>
                </div>
                <Switch
                  checked={preferences.content.includeDeclarations}
                  onCheckedChange={(v) => updateContent('includeDeclarations', v)}
                />
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button onClick={() => onSave(preferences)}>Save Section Settings</Button>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};
