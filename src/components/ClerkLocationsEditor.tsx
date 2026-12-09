import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { Loader2, MapPin, Plus, Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface ClerkLocation {
  id: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
}

interface ClerkSettings {
  start_location_id: string | null;
  end_location_id: string | null;
}

export const ClerkLocationsEditor = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [locations, setLocations] = useState<ClerkLocation[]>([]);
  const [settings, setSettings] = useState<ClerkSettings>({
    start_location_id: null,
    end_location_id: null,
  });
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [newLocation, setNewLocation] = useState({
    name: '',
    address: '',
    latitude: '',
    longitude: '',
  });
  const [geocoding, setGeocoding] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Load locations
      const { data: locationsData } = await supabase
        .from('clerk_locations' as any)
        .select('*')
        .eq('user_id', user.id)
        .order('name');

      setLocations((locationsData as any[]) || []);

      // Load clerk settings
      const { data: settingsData } = await supabase
        .from('clerk_settings' as any)
        .select('start_location_id, end_location_id')
        .eq('user_id', user.id)
        .single();

      if (settingsData) {
        setSettings({
          start_location_id: (settingsData as any).start_location_id,
          end_location_id: (settingsData as any).end_location_id,
        });
      }
    } catch (error) {
      console.error('Error loading locations:', error);
    } finally {
      setLoading(false);
    }
  };

  const geocodeAddress = async () => {
    if (!newLocation.address.trim()) {
      toast.error('Please enter an address');
      return;
    }

    setGeocoding(true);
    try {
      const { data, error } = await supabase.functions.invoke('geocode-address', {
        body: { address: newLocation.address },
      });

      if (error) throw error;

      if (data?.latitude && data?.longitude) {
        setNewLocation({
          ...newLocation,
          latitude: data.latitude.toString(),
          longitude: data.longitude.toString(),
        });
        toast.success('Address geocoded successfully');
      } else {
        toast.error('Could not find coordinates for this address');
      }
    } catch (error: any) {
      console.error('Geocoding error:', error);
      toast.error('Failed to geocode address');
    } finally {
      setGeocoding(false);
    }
  };

  const handleAddLocation = async () => {
    if (!newLocation.name || !newLocation.latitude || !newLocation.longitude) {
      toast.error('Please fill in name and coordinates');
      return;
    }

    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: profile } = await supabase
        .from('profiles')
        .select('org_id')
        .eq('id', user.id)
        .single();

      if (!profile?.org_id) throw new Error('No organization');

      const { error } = await supabase
        .from('clerk_locations' as any)
        .insert({
          user_id: user.id,
          org_id: profile.org_id,
          name: newLocation.name,
          address: newLocation.address || null,
          latitude: parseFloat(newLocation.latitude),
          longitude: parseFloat(newLocation.longitude),
        });

      if (error) throw error;

      toast.success('Location added');
      setAddDialogOpen(false);
      setNewLocation({ name: '', address: '', latitude: '', longitude: '' });
      loadData();
    } catch (error: any) {
      console.error('Error adding location:', error);
      toast.error(error.message || 'Failed to add location');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLocation = async (locationId: string) => {
    try {
      const { error } = await supabase
        .from('clerk_locations' as any)
        .delete()
        .eq('id', locationId);

      if (error) throw error;

      toast.success('Location deleted');
      loadData();
    } catch (error: any) {
      console.error('Error deleting location:', error);
      toast.error('Failed to delete location');
    }
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: profile } = await supabase
        .from('profiles')
        .select('org_id')
        .eq('id', user.id)
        .single();

      if (!profile?.org_id) throw new Error('No organization');

      // Upsert clerk settings
      const { error } = await supabase
        .from('clerk_settings' as any)
        .upsert({
          user_id: user.id,
          org_id: profile.org_id,
          start_location_id: settings.start_location_id,
          end_location_id: settings.end_location_id,
        }, { onConflict: 'user_id' });

      if (error) throw error;

      toast.success('Start/end points saved');
    } catch (error: any) {
      console.error('Error saving settings:', error);
      toast.error('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin" />
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapPin className="h-5 w-5" />
            Saved Locations
          </CardTitle>
          <CardDescription>
            Add locations like home or office to use as start/end points for your daily routes
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Location list */}
          <div className="space-y-2">
            {locations.length === 0 ? (
              <p className="text-sm text-muted-foreground">No saved locations yet</p>
            ) : (
              locations.map((loc) => (
                <div key={loc.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div>
                    <p className="font-medium">{loc.name}</p>
                    <p className="text-sm text-muted-foreground">{loc.address || `${loc.latitude}, ${loc.longitude}`}</p>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => handleDeleteLocation(loc.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))
            )}
          </div>

          <Button variant="outline" onClick={() => setAddDialogOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Add Location
          </Button>

          {/* Start/End point selection */}
          {locations.length > 0 && (
            <div className="space-y-4 pt-4 border-t">
              <h4 className="font-medium">Daily Route Settings</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Start Point</Label>
                  <Select
                    value={settings.start_location_id || 'none'}
                    onValueChange={(value) => setSettings({ ...settings, start_location_id: value === 'none' ? null : value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select start location" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None (use first property)</SelectItem>
                      {locations.map((loc) => (
                        <SelectItem key={loc.id} value={loc.id}>{loc.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>End Point</Label>
                  <Select
                    value={settings.end_location_id || 'none'}
                    onValueChange={(value) => setSettings({ ...settings, end_location_id: value === 'none' ? null : value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select end location" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None (end at last property)</SelectItem>
                      {locations.map((loc) => (
                        <SelectItem key={loc.id} value={loc.id}>{loc.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button onClick={handleSaveSettings} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                Save Route Settings
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add New Location</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input
                placeholder="e.g., Home, Office"
                value={newLocation.name}
                onChange={(e) => setNewLocation({ ...newLocation, name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Address</Label>
              <div className="flex gap-2">
                <Input
                  placeholder="Enter address to geocode"
                  value={newLocation.address}
                  onChange={(e) => setNewLocation({ ...newLocation, address: e.target.value })}
                />
                <Button variant="outline" onClick={geocodeAddress} disabled={geocoding}>
                  {geocoding ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Find'}
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Latitude</Label>
                <Input
                  type="number"
                  step="any"
                  placeholder="51.5074"
                  value={newLocation.latitude}
                  onChange={(e) => setNewLocation({ ...newLocation, latitude: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Longitude</Label>
                <Input
                  type="number"
                  step="any"
                  placeholder="-0.1278"
                  value={newLocation.longitude}
                  onChange={(e) => setNewLocation({ ...newLocation, longitude: e.target.value })}
                />
              </div>
            </div>
            <Button onClick={handleAddLocation} disabled={saving} className="w-full">
              {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Add Location
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};