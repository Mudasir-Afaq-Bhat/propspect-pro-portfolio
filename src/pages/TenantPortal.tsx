import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { NotificationBell } from '@/components/NotificationBell';
import { LogOut, Home, FileText, Upload, Building2, Calendar, ClipboardList } from 'lucide-react';
import { toast } from 'sonner';
import { Logo } from '@/components/Logo';
import { TenantPropertyCard } from '@/components/tenant/TenantPropertyCard';
import { TenantDocumentUpload } from '@/components/tenant/TenantDocumentUpload';
import { TenantUpcomingInspections } from '@/components/tenant/TenantUpcomingInspections';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { format } from 'date-fns';

interface TenantProperty {
  id: string;
  property_id: string;
  unit_id: string | null;
  tenancy_start: string | null;
  tenancy_end: string | null;
  is_current: boolean;
  property: {
    id: string;
    address_line1: string;
    address_line2: string | null;
    city: string;
    postcode: string | null;
    property_type: string | null;
    bedrooms: number | null;
    bathrooms: number | null;
  };
  unit?: {
    id: string;
    unit_number: string;
    unit_name: string | null;
  } | null;
}

interface TenantReport {
  id: string;
  type: string;
  status: string;
  created_at: string;
  finalized_at: string | null;
  scheduled_at: string | null;
  property_id: string;
  report_number: number | null;
}

interface Profile {
  name: string;
  surname: string | null;
  email: string;
}

const TenantPortal = () => {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [properties, setProperties] = useState<TenantProperty[]>([]);
  const [reports, setReports] = useState<TenantReport[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>('inspections');

  useEffect(() => {
    const loadData = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        
        if (!user) {
          navigate('/auth');
          return;
        }

        // Check if user has tenant role
        const { data: roleData } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', user.id)
          .single();

        // Note: routing is now handled by ProtectedRoute, so we just proceed if user is authenticated

        // Load profile
        const { data: profileData } = await supabase
          .from('profiles')
          .select('name, surname, email')
          .eq('id', user.id)
          .single();

        if (profileData) {
          setProfile(profileData);
        }

        // Load tenant's linked properties
        const { data: tenantProperties, error: propError } = await supabase
          .from('tenant_properties')
          .select(`
            id,
            property_id,
            unit_id,
            tenancy_start,
            tenancy_end,
            is_current,
            property:properties(
              id,
              address_line1,
              address_line2,
              city,
              postcode,
              property_type,
              bedrooms,
              bathrooms
            )
          `)
          .eq('tenant_user_id', user.id)
          .eq('is_current', true);

        if (propError) {
          console.error('Error loading properties:', propError);
        } else if (tenantProperties) {
          // Transform the data to handle the nested property object
          const transformedProperties = tenantProperties.map(tp => ({
            ...tp,
            property: Array.isArray(tp.property) ? tp.property[0] : tp.property
          })).filter(tp => tp.property) as TenantProperty[];
          
          setProperties(transformedProperties);
          
          if (transformedProperties.length > 0) {
            setSelectedPropertyId(transformedProperties[0].property_id);
          }
        }

        // Load reports for tenant's properties
        const { data: propertyReports } = await supabase
          .from('reports')
          .select('id, type, status, created_at, finalized_at, scheduled_at, property_id, report_number')
          .in('status', ['awaiting_signature', 'finalized'])
          .order('created_at', { ascending: false });

        // Also load reports the tenant is directly assigned to via report_tenants
        const { data: assignedRows } = await supabase
          .from('report_tenants')
          .select('report_id')
          .or(`tenant_user_id.eq.${user.id},email.eq.${(profileData?.email || '').toLowerCase()}`);
        const assignedIds = (assignedRows || []).map((r: any) => r.report_id);

        let assignedReports: any[] = [];
        if (assignedIds.length > 0) {
          const { data } = await supabase
            .from('reports')
            .select('id, type, status, created_at, finalized_at, scheduled_at, property_id, report_number')
            .in('id', assignedIds);
          assignedReports = data || [];
        }

        // Merge & dedupe
        const merged = new Map<string, TenantReport>();
        (propertyReports || []).forEach((r: any) => merged.set(r.id, r));
        assignedReports.forEach((r: any) => merged.set(r.id, r));
        setReports(Array.from(merged.values()));
      } catch (error: any) {
        console.error('Error loading data:', error);
        toast.error('Failed to load tenant data');
      } finally {
        setLoading(false);
      }
    };

    loadData();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        navigate('/auth');
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [navigate]);

  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error('Error signing out');
    } else {
      navigate('/');
    }
  };

  const getPropertyReports = (propertyId: string) => {
    if (!propertyId) return reports;
    return reports.filter(r => r.property_id === propertyId);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-secondary/10">
      {/* Header */}
      <header className="border-b bg-background/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-3 sm:px-4 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <div className="flex items-center cursor-pointer shrink-0" onClick={() => navigate('/tenant')}>
              <Logo className="h-7 sm:h-8" />
            </div>
            <span className="hidden sm:inline text-sm text-muted-foreground font-medium px-2 py-1 bg-secondary rounded">
              Tenant Portal
            </span>
          </div>
          <div className="flex items-center gap-1 sm:gap-4">
            <NotificationBell />
            <Button variant="ghost" size="sm" onClick={handleSignOut} className="px-2 sm:px-3">
              <LogOut className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-3 sm:px-4 py-4 sm:py-8">
        <div className="space-y-6 sm:space-y-8">
          {/* Welcome Section */}
          <div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold mb-1 sm:mb-2">
              Welcome, {profile?.name || 'Tenant'}!
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground">
              Access your property reports and manage your documents
            </p>
          </div>

          {properties.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <Building2 className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold mb-2">No Properties Linked</h3>
                <p className="text-muted-foreground">
                  You don't have any properties linked to your account yet.
                  Please contact your property manager to get access.
                </p>
              </CardContent>
            </Card>
          ) : (
            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
              <TabsList>
                <TabsTrigger value="inspections" className="flex items-center gap-2">
                  <ClipboardList className="h-4 w-4" />
                  Upcoming Inspections
                </TabsTrigger>
                <TabsTrigger value="properties" className="flex items-center gap-2">
                  <Home className="h-4 w-4" />
                  My Properties
                </TabsTrigger>
                <TabsTrigger value="reports" className="flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  Reports
                </TabsTrigger>
                <TabsTrigger value="documents" className="flex items-center gap-2">
                  <Upload className="h-4 w-4" />
                  Documents
                </TabsTrigger>
              </TabsList>

              <TabsContent value="inspections" className="space-y-4">
                <TenantUpcomingInspections 
                  tenantUserId={profile?.email || ''}
                  propertyIds={properties.map(p => p.property_id)}
                />
              </TabsContent>

              <TabsContent value="properties" className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {properties.map((tp) => (
                    <TenantPropertyCard
                      key={tp.id}
                      property={tp.property}
                      unit={tp.unit}
                      tenancyStart={tp.tenancy_start}
                      tenancyEnd={tp.tenancy_end}
                      reportCount={getPropertyReports(tp.property_id).length}
                      onViewReports={() => {
                        setSelectedPropertyId(tp.property_id);
                        setActiveTab('reports');
                      }}
                    />
                  ))}
                </div>
              </TabsContent>

              <TabsContent value="reports" className="space-y-4">
                {selectedPropertyId && (
                  <div className="mb-4">
                    <label className="text-sm font-medium mb-2 block">Filter by Property</label>
                    <select
                      className="border rounded-md px-3 py-2 bg-background"
                      value={selectedPropertyId}
                      onChange={(e) => setSelectedPropertyId(e.target.value)}
                    >
                      <option value="">All Properties</option>
                      {properties.map((tp) => (
                        <option key={tp.property_id} value={tp.property_id}>
                          {tp.property.address_line1}, {tp.property.city}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid gap-4">
                  {getPropertyReports(selectedPropertyId || '').length === 0 ? (
                    <Card>
                      <CardContent className="py-8 text-center">
                        <FileText className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
                        <p className="text-muted-foreground">No reports available yet.</p>
                      </CardContent>
                    </Card>
                  ) : (
                    getPropertyReports(selectedPropertyId || '').map((report) => (
                      <Card 
                        key={report.id} 
                        className={`hover:shadow-md transition-shadow cursor-pointer ${
                          report.status === 'awaiting_signature' ? 'border-amber-500 border-2' : ''
                        }`}
                        onClick={() => navigate(`/tenant/report/${report.id}`)}
                      >
                        <CardHeader className="pb-2">
                          <div className="flex items-center justify-between">
                            <CardTitle className="text-lg capitalize">
                              {report.type.replace('_', ' ')} Report
                              {report.report_number && ` #${report.report_number}`}
                            </CardTitle>
                            {report.status === 'awaiting_signature' ? (
                              <span className="text-xs px-2 py-1 bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-100 rounded-full font-medium">
                                Awaiting Your Signature
                              </span>
                            ) : (
                              <span className="text-xs px-2 py-1 bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100 rounded-full">
                                Finalized
                              </span>
                            )}
                          </div>
                          <CardDescription>
                            {report.finalized_at ? (
                              <span className="flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                Finalized on {format(new Date(report.finalized_at), 'PPP')}
                              </span>
                            ) : (
                              <span className="flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                Created on {format(new Date(report.created_at), 'PPP')}
                              </span>
                            )}
                          </CardDescription>
                        </CardHeader>
                        <CardContent>
                          <Button 
                            variant={report.status === 'awaiting_signature' ? 'default' : 'outline'} 
                            size="sm"
                          >
                            {report.status === 'awaiting_signature' ? 'Sign Report' : 'View Report'}
                          </Button>
                        </CardContent>
                      </Card>
                    ))
                  )}
                </div>
              </TabsContent>

              <TabsContent value="documents" className="space-y-4">
                {properties.length > 0 && (
                  <TenantDocumentUpload
                    tenantProperties={properties}
                  />
                )}
              </TabsContent>
            </Tabs>
          )}
        </div>
      </main>
    </div>
  );
};

export default TenantPortal;
