import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import { NotificationBell } from '@/components/NotificationBell';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PropertyFilterSidebar, PropertyFilters } from '@/components/PropertyFilterSidebar';
import { PropertyMapView } from '@/components/PropertyMapView';
import { exportPropertiesToCSV } from '@/utils/csvExport';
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
import {
  Home,
  LogOut,
  FileText,
  Eye,
  MapPin,
  Search,
  Trash2,
  Download,
} from 'lucide-react';
import { toast } from 'sonner';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/AppSidebar';
import { Logo } from '@/components/Logo';
import { useTranslation } from 'react-i18next';
import { PropertyForm } from '@/components/PropertyForm';
import { useUserRole } from '@/hooks/useUserRole';
import { RequestBookingDialog } from '@/components/RequestBookingDialog';
import { Calendar } from 'lucide-react';

interface Property {
  id: string;
  address_line1: string;
  address_line2: string;
  city: string;
  postcode: string;
  property_type: string;
  furnishing_status: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  remote_id: string | null;
  uprn: string | null;
  tags: string[] | null;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
}

const Properties = () => {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const { orgId, loading: roleLoading, isAgent, isAdmin } = useUserRole();
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);
  const [filters, setFilters] = useState<PropertyFilters>({});
  const [availableTags, setAvailableTags] = useState<string[]>([]);
  const [availableCities, setAvailableCities] = useState<string[]>([]);
  const [bookingDialog, setBookingDialog] = useState<{ open: boolean; propertyId?: string }>({ open: false });

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        navigate('/auth');
        return;
      }
    };

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        navigate('/auth');
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [navigate]);

  useEffect(() => {
    if (roleLoading) return;
    loadProperties();
  }, [orgId, roleLoading]);

  const loadProperties = async () => {
    try {
      if (!orgId) {
        setProperties([]);
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from('properties')
        .select('*')
        .eq('org_id', orgId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setProperties(data || []);
      
      // Extract unique tags for filtering
      const allTags = new Set<string>();
      const allCities = new Set<string>();
      data?.forEach(prop => {
        prop.tags?.forEach((tag: string) => allTags.add(tag));
        if (prop.city) allCities.add(prop.city);
      });
      setAvailableTags(Array.from(allTags));
      setAvailableCities(Array.from(allCities).sort());
    } catch (error: any) {
      console.error('Error loading properties:', error);
      toast.error('Failed to load properties');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error('Error signing out');
    } else {
      navigate('/');
    }
  };

  const handleFormSuccess = () => {
    setDialogOpen(false);
    setEditingProperty(null);
    loadProperties();
  };

  const handleDeleteProperty = async (propertyId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    
    if (!confirm('Are you sure you want to delete this property? This will also delete all associated reports and data.')) return;

    try {
      const { error } = await supabase
        .from('properties')
        .delete()
        .eq('id', propertyId);

      if (error) throw error;
      
      toast.success('Property deleted successfully');
      loadProperties();
    } catch (error: any) {
      console.error('Error deleting property:', error);
      toast.error('Failed to delete property');
    }
  };

  const filteredProperties = properties.filter(property => {
    const query = searchQuery.toLowerCase();
    const matchesSearch = 
      property.address_line1.toLowerCase().includes(query) ||
      property.city.toLowerCase().includes(query) ||
      property.postcode?.toLowerCase().includes(query) ||
      property.property_type?.toLowerCase().includes(query);
    
    // Apply filters
    if (filters.minBedrooms && (property.bedrooms || 0) < filters.minBedrooms) return false;
    if (filters.maxBedrooms && (property.bedrooms || 0) > filters.maxBedrooms) return false;
    if (filters.propertyType && property.property_type !== filters.propertyType) return false;
    if (filters.furnishingStatus && property.furnishing_status !== filters.furnishingStatus) return false;
    if (filters.remoteId && !property.remote_id?.toLowerCase().includes(filters.remoteId.toLowerCase())) return false;
    if (filters.uprn && !property.uprn?.toLowerCase().includes(filters.uprn.toLowerCase())) return false;
    if (filters.tags && filters.tags.length > 0) {
      const hasTag = filters.tags.some(tag => property.tags?.includes(tag));
      if (!hasTag) return false;
    }
    if (filters.city && property.city !== filters.city) return false;
    
    return matchesSearch;
  });

  const handleExportCSV = () => {
    exportPropertiesToCSV(filteredProperties);
    toast.success(`Exported ${filteredProperties.length} properties to CSV`);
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

          {/* Main Content */}
          <main className="flex-1 px-3 sm:px-4 lg:container lg:mx-auto py-4 sm:py-6 lg:py-8">
            <div className="flex flex-col lg:flex-row gap-4 lg:gap-6">
              {/* Filter Sidebar */}
              <div className="hidden lg:block w-80 flex-shrink-0">
                <PropertyFilterSidebar
                  filters={filters}
                  onFiltersChange={setFilters}
                  availableTags={availableTags}
                  availableCities={availableCities}
                />
              </div>

              {/* Properties List */}
              <div className="flex-1 space-y-4 sm:space-y-6 min-w-0">
                {/* Header */}
                <div className="flex flex-col gap-3 sm:gap-4">
                  <div>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold">{t('properties.title')}</h1>
                    <p className="text-sm sm:text-base text-muted-foreground mt-1">
                      {filteredProperties.length} of {properties.length} properties
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
                    <div className="relative flex-1">
                      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Search properties..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-9 h-10"
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        onClick={handleExportCSV}
                        disabled={filteredProperties.length === 0}
                        className="flex-1 sm:flex-none h-10"
                        size="sm"
                      >
                        <Download className="h-4 w-4 sm:mr-2" />
                        <span className="hidden sm:inline">Export</span>
                      </Button>
                      {(isAgent || isAdmin) && (
                        <Button variant="outline" onClick={() => setBookingDialog({ open: true })} className="flex-1 sm:flex-none h-10" size="sm">
                          <Calendar className="h-4 w-4 sm:mr-2" />
                          <span className="hidden sm:inline">{isAgent && !isAdmin ? 'Request Booking' : 'New Booking'}</span>
                          <span className="sm:hidden">{isAgent && !isAdmin ? '+ Request' : '+ Booking'}</span>
                        </Button>
                      )}
                      <Button onClick={() => setDialogOpen(true)} className="flex-1 sm:flex-none h-10" size="sm">
                        <span className="sm:hidden">+ Add</span>
                        <span className="hidden sm:inline">{t('properties.addNew')}</span>
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Tabs for List and Map View */}
                <Tabs defaultValue="list" className="w-full">
                  <TabsList className="grid w-full max-w-[400px] grid-cols-2">
                    <TabsTrigger value="list">List View</TabsTrigger>
                    <TabsTrigger value="map">Map View</TabsTrigger>
                  </TabsList>

                  <TabsContent value="list" className="space-y-6 mt-6">
                    {/* Properties Cards Grid */}
                    {filteredProperties.length === 0 ? (
                <Card className="border-2 border-dashed">
                  <CardContent className="flex flex-col items-center justify-center py-12">
                    <MapPin className="h-12 w-12 text-muted-foreground mb-4" />
                    <p className="text-lg font-medium mb-2">
                      {searchQuery ? 'No properties found' : 'No properties yet'}
                    </p>
                    <p className="text-muted-foreground mb-6">
                      {searchQuery ? 'Try a different search term' : 'Add your first property to get started'}
                    </p>
                    {!searchQuery && (
                      <Button onClick={() => setDialogOpen(true)}>
                        {t('properties.addNew')}
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ) : (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredProperties.map((property) => (
                    <Card key={property.id} className="hover:shadow-lg transition-shadow cursor-pointer"
                      onClick={() => navigate(`/properties/${property.id}`)}
                    >
                      <CardHeader>
                        <CardTitle className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <MapPin className="h-5 w-5 text-primary" />
                            {property.address_line1}
                          </div>
                          {property.furnishing_status && (
                            <Badge variant="secondary" className="text-xs">
                              {property.furnishing_status === 'furnished' ? 'FUR' :
                               property.furnishing_status === 'unfurnished' ? 'UNF' :
                               property.furnishing_status === 'part_furnished' ? 'PAR' : ''}
                            </Badge>
                          )}
                        </CardTitle>
                        <CardDescription>
                          {property.city} {property.postcode && `• ${property.postcode}`}
                          {property.bedrooms && (
                            <span className="ml-2">• {property.bedrooms} bed</span>
                          )}
                          {property.bathrooms && (
                            <span className="ml-1">• {property.bathrooms} bath</span>
                          )}
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-3">
                          {(property.remote_id || property.uprn) && (
                            <div className="text-xs text-muted-foreground space-y-1">
                              {property.remote_id && <div>Remote ID: {property.remote_id}</div>}
                              {property.uprn && <div>UPRN: {property.uprn}</div>}
                            </div>
                          )}
                          {property.tags && property.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {property.tags.map((tag, idx) => (
                                <Badge key={idx} variant="outline" className="text-xs">
                                  {tag}
                                </Badge>
                              ))}
                            </div>
                          )}
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-muted-foreground capitalize">
                              {property.property_type}
                            </span>
                            <div className="flex gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate(`/properties/${property.id}`);
                                }}
                              >
                                <Eye className="h-4 w-4 mr-2" />
                                View
                              </Button>
                              {isAgent && !isAdmin ? (
                                <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); setBookingDialog({ open: true, propertyId: property.id }); }}>
                                  <Calendar className="h-4 w-4 mr-2" />
                                  Request
                                </Button>
                              ) : (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={(e) => handleDeleteProperty(property.id, e)}
                                >
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              )}
                             </div>
                           </div>
                         </div>
                       </CardContent>
                     </Card>
                    ))}
                 </div>
               )}
                  </TabsContent>

                  <TabsContent value="map" className="mt-6">
                    <PropertyMapView properties={filteredProperties} />
                  </TabsContent>
                </Tabs>
             </div>
           </div>
         </main>

        {/* Add/Edit Property Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>
                  {editingProperty ? 'Edit Property' : 'Add New Property'}
                </DialogTitle>
                <DialogDescription>
                  {editingProperty
                    ? 'Update property details'
                    : 'Add a new property to your portfolio'}
                </DialogDescription>
              </DialogHeader>
              <PropertyForm
                propertyId={editingProperty?.id}
                initialData={editingProperty || undefined}
                onSuccess={handleFormSuccess}
                onCancel={() => setDialogOpen(false)}
              />
            </DialogContent>
          </Dialog>
          <RequestBookingDialog
            open={bookingDialog.open}
            onOpenChange={(o) => setBookingDialog({ open: o })}
            propertyId={bookingDialog.propertyId}
            onCreated={() => navigate('/reports')}
          />
        </div>
      </div>
    </SidebarProvider>
  );
};

export default Properties;
