import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { UserPlus, Users, Trash2, Loader2, Calendar, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';

interface PropertyUnit {
  id: string;
  unit_number: string;
  unit_name: string | null;
}

interface LinkedTenant {
  id: string;
  tenant_user_id: string;
  unit_id: string | null;
  tenancy_start: string | null;
  tenancy_end: string | null;
  is_current: boolean;
  tenant?: {
    name: string;
    email: string;
  };
  unit?: {
    unit_number: string;
    unit_name: string | null;
  } | null;
}

interface TenantLinkingProps {
  propertyId: string;
  orgId: string;
  units?: PropertyUnit[];
}

export const TenantLinking = ({ propertyId, orgId, units = [] }: TenantLinkingProps) => {
  const [linkedTenants, setLinkedTenants] = useState<LinkedTenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  
  // Form state
  const [email, setEmail] = useState('');
  const [selectedUnit, setSelectedUnit] = useState<string>('');
  const [tenancyStart, setTenancyStart] = useState('');
  const [tenancyEnd, setTenancyEnd] = useState('');

  const loadLinkedTenants = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('tenant_properties')
        .select(`
          id,
          tenant_user_id,
          unit_id,
          tenancy_start,
          tenancy_end,
          is_current
        `)
        .eq('property_id', propertyId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Fetch tenant profiles separately
      if (data && data.length > 0) {
        const tenantIds = data.map(d => d.tenant_user_id);
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, name, email')
          .in('id', tenantIds);

        // Map profiles to tenants
        const profileMap = new Map(profiles?.map(p => [p.id, p]) || []);
        
        // Also get units if any
        const unitIds = data.filter(d => d.unit_id).map(d => d.unit_id!);
        let unitMap = new Map();
        if (unitIds.length > 0) {
          const { data: unitData } = await supabase
            .from('property_units')
            .select('id, unit_number, unit_name')
            .in('id', unitIds);
          unitMap = new Map(unitData?.map(u => [u.id, u]) || []);
        }

        const enrichedData = data.map(item => ({
          ...item,
          tenant: profileMap.get(item.tenant_user_id) as { name: string; email: string } | undefined,
          unit: item.unit_id ? unitMap.get(item.unit_id) : null
        }));

        setLinkedTenants(enrichedData);
      } else {
        setLinkedTenants([]);
      }
    } catch (error) {
      console.error('Error loading tenants:', error);
    } finally {
      setLoading(false);
    }
  }, [propertyId]);

  useEffect(() => {
    loadLinkedTenants();
  }, [loadLinkedTenants]);

  const handleLinkTenant = async () => {
    if (!email) {
      toast.error('Please enter an email address');
      return;
    }

    setSubmitting(true);
    try {
      // Find user by email
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('id')
        .eq('email', email.toLowerCase())
        .single();

      if (profileError || !profile) {
        toast.error('User not found. They need to sign up first.');
        return;
      }

      // Check if user has tenant role
      const { data: roleData } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', profile.id)
        .single();

      if (!roleData || roleData.role !== 'tenant') {
        // If no role or different role, we might want to update it
        // For now, just notify
        toast.error('User does not have a tenant role. Please invite them as a tenant first.');
        return;
      }

      // Check if already linked
      const { data: existingLink } = await supabase
        .from('tenant_properties')
        .select('id')
        .eq('tenant_user_id', profile.id)
        .eq('property_id', propertyId)
        .eq('unit_id', selectedUnit || null)
        .single();

      if (existingLink) {
        toast.error('This tenant is already linked to this property/unit');
        return;
      }

      // Create link
      const { error: insertError } = await supabase
        .from('tenant_properties')
        .insert({
          tenant_user_id: profile.id,
          property_id: propertyId,
          unit_id: selectedUnit || null,
          org_id: orgId,
          tenancy_start: tenancyStart || null,
          tenancy_end: tenancyEnd || null,
          is_current: true,
        });

      if (insertError) throw insertError;

      toast.success('Tenant linked successfully');
      setDialogOpen(false);
      resetForm();
      loadLinkedTenants();
    } catch (error: any) {
      console.error('Error linking tenant:', error);
      toast.error(error.message || 'Failed to link tenant');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlinkTenant = async (linkId: string) => {
    if (!confirm('Are you sure you want to remove this tenant from the property?')) return;

    try {
      const { error } = await supabase
        .from('tenant_properties')
        .update({ is_current: false })
        .eq('id', linkId);

      if (error) throw error;

      toast.success('Tenant unlinked');
      loadLinkedTenants();
    } catch (error) {
      console.error('Error unlinking tenant:', error);
      toast.error('Failed to unlink tenant');
    }
  };

  const resetForm = () => {
    setEmail('');
    setSelectedUnit('');
    setTenancyStart('');
    setTenancyEnd('');
  };

  const currentTenants = linkedTenants.filter(t => t.is_current);
  const pastTenants = linkedTenants.filter(t => !t.is_current);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Linked Tenants
            </CardTitle>
            <CardDescription>
              Manage tenants who have access to this property's portal
            </CardDescription>
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <UserPlus className="h-4 w-4 mr-2" />
                Link Tenant
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Link Tenant to Property</DialogTitle>
                <DialogDescription>
                  Link an existing tenant user to this property. They will be able to view reports and upload documents.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div className="space-y-2">
                  <Label htmlFor="tenant-email">Tenant Email</Label>
                  <Input
                    id="tenant-email"
                    type="email"
                    placeholder="tenant@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    The tenant must already have an account with the "tenant" role.
                  </p>
                </div>

                {units.length > 0 && (
                  <div className="space-y-2">
                    <Label>Unit (optional)</Label>
                    <Select value={selectedUnit} onValueChange={setSelectedUnit}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select unit" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="">No specific unit</SelectItem>
                        {units.map((unit) => (
                          <SelectItem key={unit.id} value={unit.id}>
                            {unit.unit_number}{unit.unit_name && ` - ${unit.unit_name}`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="tenancy-start">Tenancy Start</Label>
                    <Input
                      id="tenancy-start"
                      type="date"
                      value={tenancyStart}
                      onChange={(e) => setTenancyStart(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tenancy-end">Tenancy End</Label>
                    <Input
                      id="tenancy-end"
                      type="date"
                      value={tenancyEnd}
                      onChange={(e) => setTenancyEnd(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-4">
                  <Button variant="outline" onClick={() => setDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={handleLinkTenant} disabled={submitting || !email}>
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Linking...
                      </>
                    ) : (
                      'Link Tenant'
                    )}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : currentTenants.length === 0 && pastTenants.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <AlertCircle className="h-10 w-10 mx-auto mb-3 opacity-50" />
            <p>No tenants linked to this property yet</p>
          </div>
        ) : (
          <div className="space-y-6">
            {currentTenants.length > 0 && (
              <div>
                <h4 className="text-sm font-medium mb-3 text-muted-foreground">Current Tenants</h4>
                <div className="divide-y rounded-md border">
                  {currentTenants.map((link) => (
                    <div key={link.id} className="p-4 flex items-center justify-between">
                      <div>
                        <p className="font-medium">{link.tenant?.name || 'Unknown'}</p>
                        <p className="text-sm text-muted-foreground">{link.tenant?.email}</p>
                        {link.unit && (
                          <p className="text-sm text-muted-foreground">
                            Unit: {link.unit.unit_number}{link.unit.unit_name && ` - ${link.unit.unit_name}`}
                          </p>
                        )}
                        {(link.tenancy_start || link.tenancy_end) && (
                          <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                            <Calendar className="h-3 w-3" />
                            {link.tenancy_start && format(new Date(link.tenancy_start), 'PP')}
                            {link.tenancy_start && link.tenancy_end && ' - '}
                            {link.tenancy_end && format(new Date(link.tenancy_end), 'PP')}
                          </p>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleUnlinkTenant(link.id)}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {pastTenants.length > 0 && (
              <div>
                <h4 className="text-sm font-medium mb-3 text-muted-foreground">Past Tenants</h4>
                <div className="divide-y rounded-md border opacity-60">
                  {pastTenants.map((link) => (
                    <div key={link.id} className="p-4 flex items-center justify-between">
                      <div>
                        <p className="font-medium">{link.tenant?.name || 'Unknown'}</p>
                        <p className="text-sm text-muted-foreground">{link.tenant?.email}</p>
                        {link.unit && (
                          <p className="text-sm text-muted-foreground">
                            Unit: {link.unit.unit_number}
                          </p>
                        )}
                        {(link.tenancy_start || link.tenancy_end) && (
                          <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                            <Calendar className="h-3 w-3" />
                            {link.tenancy_start && format(new Date(link.tenancy_start), 'PP')}
                            {' - '}
                            {link.tenancy_end ? format(new Date(link.tenancy_end), 'PP') : 'Ended'}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
