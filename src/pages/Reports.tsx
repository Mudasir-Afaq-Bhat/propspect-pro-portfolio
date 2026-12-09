import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { WorkflowStateBadge } from '@/components/WorkflowStateBadge';
import { Plus, FileText, Calendar, MapPin, AlertCircle, Filter, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/AppSidebar';
import { NotificationBell } from '@/components/NotificationBell';
import { Logo } from '@/components/Logo';
import { useUserRole } from '@/hooks/useUserRole';
import { ApproveBookingDialog } from '@/components/ApproveBookingDialog';
import { CheckCircle } from 'lucide-react';

interface Report {
  id: string;
  type: string;
  status: string;
  workflow_state: 'requested' | 'pending' | 'assigned' | 'in_progress' | 'review' | 'completed' | 'cancelled';
  reference: string | null;
  created_at: string;
  scheduled_at: string | null;
  assigned_user_id: string | null;
  property: {
    address_line1: string;
    city: string;
  };
  assigned_user?: {
    name: string | null;
    surname: string | null;
    avatar_url: string | null;
  } | null;
}

interface Property {
  id: string;
  address_line1: string;
  city: string;
}

interface Template {
  id: string;
  name: string;
  type: string;
}

const Reports = () => {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const { orgId, loading: roleLoading, isAgent, isAdmin, isClerk } = useUserRole();
  const [reports, setReports] = useState<Report[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedProperty, setSelectedProperty] = useState<string>("");
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");
  const [filterState, setFilterState] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [approveDialog, setApproveDialog] = useState<{ open: boolean; reportId?: string; scheduledAt?: string | null }>({ open: false });

  useEffect(() => {
    checkAuth();

    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        navigate('/');
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [navigate]);

  useEffect(() => {
    if (roleLoading) return;
    loadReports();
    loadProperties();
    loadTemplates();
  }, [orgId, roleLoading]);

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      navigate('/auth');
    }
  };

  const loadReports = async () => {
    try {
      if (!orgId) { setReports([]); setLoading(false); return; }
      const { data: { user } } = await supabase.auth.getUser();
      let q = supabase
        .from('reports')
        .select(`*, property:properties(address_line1, city)`)
        .eq('org_id', orgId)
        .order('created_at', { ascending: false });
      if (isAgent && !isAdmin && user) q = q.eq('created_by', user.id);
      if (isClerk && !isAdmin && user) q = q.eq('assigned_user_id', user.id);
      const { data, error } = await q;
      if (error) throw error;
      const reportsData = (data || []) as any[];

      // Fetch assigned user profiles for the submitter label
      const assignedIds = Array.from(new Set(reportsData.map((r) => r.assigned_user_id).filter(Boolean))) as string[];
      let profilesById: Record<string, { name: string | null; surname: string | null; avatar_url: string | null }> = {};
      if (assignedIds.length) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('id, name, surname, avatar_url')
          .in('id', assignedIds);
        (profs || []).forEach((p: any) => { profilesById[p.id] = { name: p.name, surname: p.surname, avatar_url: p.avatar_url }; });
      }
      setReports(reportsData.map((r) => ({ ...r, assigned_user: r.assigned_user_id ? profilesById[r.assigned_user_id] ?? null : null })));
    } catch (error: any) {
      console.error('Error loading reports:', error);
      toast.error('Failed to load reports');
    } finally {
      setLoading(false);
    }
  };

  const loadProperties = async () => {
    try {
      if (!orgId) { setProperties([]); return; }
      const { data, error } = await supabase
        .from('properties')
        .select('id, address_line1, city')
        .eq('org_id', orgId)
        .order('address_line1');

      if (error) throw error;
      setProperties(data || []);
    } catch (error: any) {
      console.error("Error loading properties:", error);
    }
  };

  const loadTemplates = async () => {
    try {
      if (!orgId) { setTemplates([]); return; }
      const { data, error } = await supabase
        .from('templates')
        .select('id, name, type, json_schema')
        .eq('org_id', orgId)
        .order('name');

      if (error) throw error;
      setTemplates(data || []);
    } catch (error: any) {
      console.error("Error loading templates:", error);
    }
  };

  const handleCreateReport = async () => {
    if (!selectedProperty || !selectedTemplate) {
      toast.error("Please select both a property and template");
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: profile } = await supabase
        .from('profiles')
        .select('org_id')
        .eq('id', user.id)
        .maybeSingle();

      if (!profile?.org_id) throw new Error('No organization found');

      const template = templates.find(t => t.id === selectedTemplate);
      
      const { data: report, error} = await supabase
        .from('reports')
        .insert([{
          property_id: selectedProperty,
          template_id: selectedTemplate,
          type: (template?.type || 'check_in') as any,
          status: 'draft' as const,
          org_id: profile.org_id,
          assigned_user_id: user.id
        }])
        .select()
        .single();

      if (error) throw error;

      // Rooms + items are seeded automatically by a DB trigger from the template's json_schema.

      toast.success("Report created successfully");
      setDialogOpen(false);
      setSelectedProperty("");
      setSelectedTemplate("");
      loadReports();
      navigate(`/report/${report.id}`);
    } catch (error: any) {
      console.error("Error creating report:", error);
      toast.error(error.message || "Failed to create report");
    }
  };

  const matchesSearch = (report: Report) =>
    searchQuery === '' ||
    report.property?.address_line1?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    report.property?.city?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    report.reference?.toLowerCase().includes(searchQuery.toLowerCase());

  const filteredReports = reports.filter(report => {
    const matchesState = filterState === 'all' || report.workflow_state === filterState;
    return matchesState && matchesSearch(report);
  });

  const searchedReports = reports.filter(matchesSearch);
  const pendingApproval = searchedReports.filter(r => r.workflow_state === 'requested');
  const awaitingReview = searchedReports.filter(r => r.workflow_state === 'review');
  const completedReports = searchedReports.filter(r => r.workflow_state === 'completed' || r.status === 'finalized');
  const otherReports = searchedReports.filter(r =>
    r.workflow_state !== 'requested' &&
    r.workflow_state !== 'review' &&
    r.workflow_state !== 'completed' &&
    r.status !== 'finalized'
  );

  const submitterName = (r: Report) => {
    const u = r.assigned_user;
    if (!u) return null;
    return [u.name, u.surname].filter(Boolean).join(' ').trim() || null;
  };

  const renderReportCard = (report: Report, opts?: { showSubmitter?: boolean }) => (
    <Card key={report.id} className="hover:shadow-lg transition-shadow cursor-pointer"
      onClick={() => navigate(`/report/${report.id}`)}>
      <CardHeader className="p-4 sm:p-6">
        <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
          <FileText className="h-4 w-4 sm:h-5 sm:w-5" />
          {report.type}
        </CardTitle>
        <CardDescription>
          <div className="flex items-center gap-1 mt-2 text-xs sm:text-sm">
            <MapPin className="h-3 w-3 sm:h-4 sm:w-4" />
            {report.property?.address_line1}, {report.property?.city}
          </div>
        </CardDescription>
      </CardHeader>
      <CardContent className="p-4 sm:p-6 pt-0">
        <div className="space-y-2">
          <div className="flex justify-between text-xs sm:text-sm items-center">
            <span className="text-muted-foreground">{t('reports.state')}:</span>
            <WorkflowStateBadge state={report.workflow_state} />
          </div>
          {opts?.showSubmitter && submitterName(report) && (
            <div className="flex justify-between text-xs sm:text-sm">
              <span className="text-muted-foreground">{t('reports.submittedBy')}:</span>
              <span className="font-medium truncate ml-2">{submitterName(report)}</span>
            </div>
          )}
          {report.reference && (
            <div className="flex justify-between text-xs sm:text-sm">
              <span className="text-muted-foreground">{t('reports.reference')}:</span>
              <span className="font-mono text-xs">{report.reference}</span>
            </div>
          )}
          <div className="flex justify-between text-xs sm:text-sm">
            <span className="text-muted-foreground">{t('reports.created')}:</span>
            <span className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {new Date(report.created_at).toLocaleDateString()}
            </span>
          </div>
          {isAdmin && report.workflow_state === 'requested' && (
            <Button
              size="sm"
              className="w-full mt-2"
              onClick={(e) => { e.stopPropagation(); setApproveDialog({ open: true, reportId: report.id, scheduledAt: report.scheduled_at }); }}
            >
              <CheckCircle className="h-4 w-4 mr-2" />
              Approve & Assign
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );

  const renderSection = (title: string, items: Report[], opts?: { showSubmitter?: boolean }) => (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <h3 className="text-lg sm:text-xl font-semibold">{title}</h3>
        <Badge variant="secondary">{items.length}</Badge>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('reports.noItemsInSection')}</p>
      ) : (
        <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((r) => renderReportCard(r, opts))}
        </div>
      )}
    </section>
  );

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

          <main className="flex-1 px-3 sm:px-4 lg:container lg:mx-auto py-4 sm:py-6 lg:py-8">
        <div className="flex flex-col gap-4 sm:gap-6 mb-4 sm:mb-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4">
            <div>
              <h2 className="text-xl sm:text-2xl lg:text-3xl font-bold">{t('reports.title')}</h2>
              <p className="text-sm sm:text-base text-muted-foreground mt-1">
                {t('reports.subtitle')}
              </p>
            </div>
            {isAdmin && (
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button className="gap-2 w-full sm:w-auto h-10">
                  <Plus className="h-4 w-4" />
                  {t('reports.newReport')}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t('reports.createNew')}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label>{t('reports.property')}</Label>
                    <Select value={selectedProperty} onValueChange={setSelectedProperty}>
                      <SelectTrigger>
                        <SelectValue placeholder={t('reports.selectProperty')} />
                      </SelectTrigger>
                      <SelectContent>
                        {properties.map((property) => (
                          <SelectItem key={property.id} value={property.id}>
                            {property.address_line1}, {property.city}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {properties.length === 0 && (
                      <p className="text-sm text-muted-foreground flex items-center gap-2">
                        <AlertCircle className="h-4 w-4" />
                        {t('reports.noProperties')}
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>{t('reports.template')}</Label>
                    <Select value={selectedTemplate} onValueChange={setSelectedTemplate}>
                      <SelectTrigger>
                        <SelectValue placeholder={t('reports.selectTemplate')} />
                      </SelectTrigger>
                      <SelectContent>
                        {templates.map((template) => (
                          <SelectItem key={template.id} value={template.id}>
                            {template.name} ({template.type})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {templates.length === 0 && (
                      <p className="text-sm text-muted-foreground flex items-center gap-2">
                        <AlertCircle className="h-4 w-4" />
                        {t('reports.noTemplates')}
                      </p>
                    )}
                  </div>
                  <Button 
                    onClick={handleCreateReport} 
                    className="w-full"
                    disabled={!selectedProperty || !selectedTemplate}
                  >
                    {t('reports.createReport')}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
            )}
            {isAgent && !isAdmin && (
              <Button className="gap-2 w-full sm:w-auto h-10" onClick={() => navigate('/properties')}>
                <Plus className="h-4 w-4" />
                Request Booking
              </Button>
            )}
          </div>

          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
            <div className="flex-1">
              <Input 
                placeholder={t('reports.searchPlaceholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-10"
              />
            </div>
            {!isAdmin && (
            <Select value={filterState} onValueChange={setFilterState}>
              <SelectTrigger className="w-full sm:w-[200px] h-10">
                <Filter className="h-4 w-4 mr-2" />
                <SelectValue placeholder={t('reports.filterByState')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('reports.allStates')}</SelectItem>
                <SelectItem value="pending">{t('reports.pending')}</SelectItem>
                <SelectItem value="assigned">{t('reports.assigned')}</SelectItem>
                <SelectItem value="in_progress">{t('reports.inProgress')}</SelectItem>
                <SelectItem value="review">{t('reports.inReview')}</SelectItem>
                <SelectItem value="completed">{t('reports.completed')}</SelectItem>
                <SelectItem value="cancelled">{t('reports.cancelled')}</SelectItem>
              </SelectContent>
            </Select>
            )}
          </div>
        </div>

        {loading ? (
          <div className="text-center py-8 sm:py-12">
           <p className="text-sm sm:text-base text-muted-foreground">{t('reports.loading')}</p>
          </div>
        ) : isAdmin ? (
          <div className="space-y-8">
            {renderSection(t('reports.sectionPendingApproval'), pendingApproval)}
            {renderSection(t('reports.sectionAwaitingReview'), awaitingReview, { showSubmitter: true })}
            {renderSection(t('reports.sectionCompleted'), completedReports)}
            {otherReports.length > 0 && renderSection(t('reports.sectionOther'), otherReports, { showSubmitter: true })}
          </div>
        ) : filteredReports.length === 0 ? (
          <Card>
            <CardContent className="py-8 sm:py-12 text-center">
              <FileText className="h-10 w-10 sm:h-12 sm:w-12 mx-auto mb-3 sm:mb-4 text-muted-foreground" />
              <h3 className="text-base sm:text-lg font-semibold mb-2">{t('reports.noReports')}</h3>
              <p className="text-sm sm:text-base text-muted-foreground mb-4">
                {t('reports.getStarted')}
              </p>
              <Button onClick={() => setDialogOpen(true)}>
                {t('reports.createReport')}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredReports.map((report) => renderReportCard(report))}
          </div>
        )}
        {approveDialog.reportId && (
          <ApproveBookingDialog
            open={approveDialog.open}
            onOpenChange={(o) => setApproveDialog({ ...approveDialog, open: o })}
            reportId={approveDialog.reportId}
            defaultScheduledAt={approveDialog.scheduledAt}
            onApproved={loadReports}
          />
        )}
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default Reports;
