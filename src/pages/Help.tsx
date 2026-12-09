import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Sparkles, FileText, Users, Calendar, Settings, LogOut } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/AppSidebar';
import { NotificationBell } from '@/components/NotificationBell';
import { Logo } from '@/components/Logo';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

const Help = () => {
  const navigate = useNavigate();
  const { t } = useTranslation('common');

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
      <div className="min-h-screen flex w-full bg-background">
        <AppSidebar />
        
        <div className="flex-1 flex flex-col min-w-0">
          {/* Header */}
          <header className="border-b bg-background/80 backdrop-blur-sm sticky top-0 z-50">
            <div className="px-3 sm:px-4 lg:container lg:mx-auto h-14 sm:h-16 flex items-center justify-between">
              <div className="flex items-center gap-2 sm:gap-4">
                <SidebarTrigger />
                <div className="hidden sm:flex items-center cursor-pointer" onClick={() => navigate('/dashboard')}>
                  <Logo className="h-7 sm:h-8" />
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

          <main className="flex-1 px-3 sm:px-4 lg:container lg:mx-auto py-4 sm:py-6 lg:py-8 max-w-5xl">
            <div className="mb-6 sm:mb-8">
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold mb-1 sm:mb-2">Help & Documentation</h1>
              <p className="text-sm sm:text-base text-muted-foreground">
                Learn how to use Propspect Pro and integrate with the AI features
              </p>
            </div>

            <Tabs defaultValue="getting-started" className="space-y-6">
          <TabsList className="w-full flex sm:grid sm:grid-cols-4 overflow-x-auto justify-start sm:justify-stretch">
            <TabsTrigger value="getting-started" className="flex-shrink-0">Getting Started</TabsTrigger>
            <TabsTrigger value="ai-upload" className="flex-shrink-0">AI Upload</TabsTrigger>
            <TabsTrigger value="team" className="flex-shrink-0">Team & Roles</TabsTrigger>
            <TabsTrigger value="features" className="flex-shrink-0">Features</TabsTrigger>
          </TabsList>

          <TabsContent value="getting-started" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5" />
                  Quick Start Guide
                </CardTitle>
                <CardDescription>Get up and running with Prospect Pro in minutes</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Accordion type="single" collapsible className="w-full">
                  <AccordionItem value="step1">
                    <AccordionTrigger>1. Create Your First Property</AccordionTrigger>
                    <AccordionContent className="space-y-2">
                      <p>Navigate to the Properties page and click "Add New Property".</p>
                      <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                        <li>Fill in the property address and details</li>
                        <li>Add property type (apartment, house, etc.)</li>
                        <li>Save to create the property record</li>
                      </ul>
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="step2">
                    <AccordionTrigger>2. Create an Inspection Report</AccordionTrigger>
                    <AccordionContent className="space-y-2">
                      <p>Click on a property to view its details, then create a new report.</p>
                      <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                        <li>Select a template or start from scratch</li>
                        <li>Add rooms to the property</li>
                        <li>Manually add items or use AI Upload</li>
                      </ul>
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="step3">
                    <AccordionTrigger>3. Create or Use Templates</AccordionTrigger>
                    <AccordionContent className="space-y-2">
                      <p>Templates help standardize your inspections with predefined items and rooms.</p>
                      <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                        <li>Navigate to Templates page</li>
                        <li>Create a new template or use an existing one</li>
                        <li>Add rooms and expected items</li>
                        <li>Save and reuse across properties</li>
                      </ul>
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="step4">
                    <AccordionTrigger>4. Use AI Upload</AccordionTrigger>
                    <AccordionContent className="space-y-2">
                      <p>The AI Upload feature automatically detects items from images and audio.</p>
                      <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                        <li>Click AI Upload from the sidebar</li>
                        <li>Select the report and upload organized files by room</li>
                        <li>AI processes and populates items automatically</li>
                      </ul>
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="step5">
                    <AccordionTrigger>5. Complete and Export Reports</AccordionTrigger>
                    <AccordionContent className="space-y-2">
                      <p>Finalize your inspection and generate professional documents.</p>
                      <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                        <li>Review all items and add photos</li>
                        <li>Click "Complete Report" to finalize</li>
                        <li>Export as PDF or Word document</li>
                        <li>Share with clients</li>
                      </ul>
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="ai-upload" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5" />
                  AI Bulk Upload Feature
                </CardTitle>
                <CardDescription>
                  How to use AI to automatically detect and catalog items from images and audio
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <h3 className="font-semibold mb-2">How It Works</h3>
                  <ol className="list-decimal list-inside space-y-2 text-sm text-muted-foreground">
                    <li>Organize your inspection media files by room (e.g., Living Room, Kitchen, Bedroom)</li>
                    <li>Select a draft report to add items to</li>
                    <li>Upload images and/or audio files</li>
                    <li>AI processes the files through your n8n automation</li>
                    <li>Items are automatically detected and added to the report</li>
                  </ol>
                </div>

                <div>
                  <h3 className="font-semibold mb-2">File Organization</h3>
                  <div className="bg-muted p-4 rounded-lg font-mono text-sm">
                    <div>Property Folder/</div>
                    <div className="ml-4">├── Living Room/</div>
                    <div className="ml-8">│   ├── sofa.jpg</div>
                    <div className="ml-8">│   ├── tv.jpg</div>
                    <div className="ml-8">│   └── description.mp3</div>
                    <div className="ml-4">├── Kitchen/</div>
                    <div className="ml-8">│   ├── appliances.jpg</div>
                    <div className="ml-8">│   └── notes.mp3</div>
                    <div className="ml-4">└── Bedroom/</div>
                    <div className="ml-8">    ├── furniture.jpg</div>
                    <div className="ml-8">    └── details.mp3</div>
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold mb-2">Supported Formats</h3>
                  <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                    <li><strong>Images:</strong> JPG, PNG, WEBP, HEIC</li>
                    <li><strong>Audio:</strong> MP3, WAV, M4A, OGG</li>
                  </ul>
                </div>

                <div>
                  <h3 className="font-semibold mb-2">Quick Access</h3>
                  <p className="text-sm text-muted-foreground mb-2">
                    You can access AI Upload from multiple places:
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                    <li>Sidebar navigation (always available)</li>
                    <li>Dashboard quick actions</li>
                    <li>Report detail page (pre-selects the report)</li>
                  </ul>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="team" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Team Management & Roles
                </CardTitle>
                <CardDescription>
                  Manage your team members and understand user roles
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <h3 className="font-semibold mb-2">User Roles</h3>
                  <div className="space-y-3">
                    <div className="bg-muted p-3 rounded-lg">
                      <p className="font-medium text-sm">Owner</p>
                      <p className="text-xs text-muted-foreground">Full access to all features, can manage team, change roles, and delete data</p>
                    </div>
                    <div className="bg-muted p-3 rounded-lg">
                      <p className="font-medium text-sm">Manager</p>
                      <p className="text-xs text-muted-foreground">Can create properties, manage reports, invite team members, and configure settings</p>
                    </div>
                    <div className="bg-muted p-3 rounded-lg">
                      <p className="font-medium text-sm">Inspector</p>
                      <p className="text-xs text-muted-foreground">Can create and edit assigned reports, upload media, and complete inspections</p>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold mb-2">Inviting Team Members</h3>
                  <ol className="list-decimal list-inside space-y-2 text-sm text-muted-foreground">
                    <li>Go to Team Management (visible to owners and managers)</li>
                    <li>Click "Invite Member" and enter their email and desired role</li>
                    <li>An invitation link is generated and copied to your clipboard</li>
                    <li>Share the link with the new team member</li>
                    <li>They'll be automatically added to your organization when they sign up</li>
                  </ol>
                </div>

                <div>
                  <h3 className="font-semibold mb-2">Changing Roles</h3>
                  <p className="text-sm text-muted-foreground mb-2">
                    Owners can change team member roles at any time:
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                    <li>Navigate to Team Management</li>
                    <li>Click the edit icon next to a member's role</li>
                    <li>Select the new role (Inspector, Manager, or Owner)</li>
                    <li>Confirm the change</li>
                  </ul>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="features" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Settings className="h-5 w-5" />
                  Key Features
                </CardTitle>
                <CardDescription>
                  Explore Propspect Pro's powerful capabilities
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <h3 className="font-semibold mb-2 flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    Scheduling & Workflow
                  </h3>
                  <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                    <li>Schedule inspections and assign them to team members</li>
                    <li>Track report status through workflow states (pending, in progress, review, completed)</li>
                    <li>View all scheduled inspections in the calendar view</li>
                    <li>Monitor team activity through the dashboard activity feed</li>
                  </ul>
                </div>

                <div>
                  <h3 className="font-semibold mb-2 flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Templates & Reports
                  </h3>
                  <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                    <li>Create reusable templates with predefined rooms and items</li>
                    <li>Support for Check-In, Check-Out, Interim, and Snagging reports</li>
                    <li>Comprehensive inspection checklists (utilities, keys, meters, etc.)</li>
                    <li>Export reports as professional PDF or Word documents</li>
                  </ul>
                </div>

                <div>
                  <h3 className="font-semibold mb-2 flex items-center gap-2">
                    <Sparkles className="h-4 w-4" />
                    AI-Powered Processing
                  </h3>
                  <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                    <li>Automatically detect items from images and audio recordings</li>
                    <li>AI identifies item names, conditions, and descriptions</li>
                    <li>Supports organized bulk uploads by room</li>
                    <li>Background processing - no need to wait on the page</li>
                  </ul>
                </div>

                <div>
                  <h3 className="font-semibold mb-2">Analytics & Tracking</h3>
                  <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                    <li>Dashboard with workflow matrix showing report status distribution</li>
                    <li>Real-time activity feed tracking all changes</li>
                    <li>Filter and segment properties by multiple criteria</li>
                    <li>Track report completion rates and team performance</li>
                  </ul>
                </div>

                <div>
                  <h3 className="font-semibold mb-2">Multi-Unit Properties</h3>
                  <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                    <li>Support for properties with multiple units (apartments, buildings)</li>
                    <li>Separate inspections per unit</li>
                    <li>Track unit-specific details (floor, bedrooms, bathrooms)</li>
                  </ul>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default Help;
