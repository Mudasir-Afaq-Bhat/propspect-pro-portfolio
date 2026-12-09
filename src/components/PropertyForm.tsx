import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { MapPin, Loader2 } from 'lucide-react';

interface PropertyFormProps {
  onSuccess: () => void;
  onCancel: () => void;
  propertyId?: string;
  initialData?: {
    address_line1: string;
    address_line2?: string;
    city: string;
    postcode?: string;
    property_type?: string;
    notes?: string;
  };
}

export const PropertyForm = ({ onSuccess, onCancel, propertyId, initialData }: PropertyFormProps) => {
  const { t } = useTranslation('common');
  const [loading, setLoading] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [formData, setFormData] = useState({
    address_line1: initialData?.address_line1 || '',
    address_line2: initialData?.address_line2 || '',
    city: initialData?.city || '',
    postcode: initialData?.postcode || '',
    country: (initialData as any)?.country || 'United Kingdom',
    property_type: initialData?.property_type || 'apartment',
    bedrooms: (initialData as any)?.bedrooms || '',
    bathrooms: (initialData as any)?.bathrooms || '',
    furnishing_status: (initialData as any)?.furnishing_status || 'unfurnished',
    remote_id: (initialData as any)?.remote_id || '',
    uprn: (initialData as any)?.uprn || '',
    latitude: (initialData as any)?.latitude || '',
    longitude: (initialData as any)?.longitude || '',
    notes: initialData?.notes || '',
  });

  const propertyTypes = [
    { value: 'apartment', label: 'Apartment' },
    { value: 'house', label: 'House' },
    { value: 'studio', label: 'Studio' },
    { value: 'commercial', label: 'Commercial' },
    { value: 'office', label: 'Office' },
    { value: 'other', label: 'Other' },
  ];

  const geocodeAddress = async (propertyIdToUpdate?: string) => {
    if (!formData.address_line1 || !formData.city) {
      return null;
    }

    setGeocoding(true);
    try {
      const { data, error } = await supabase.functions.invoke('geocode-address', {
        body: {
          address_line1: formData.address_line1,
          address_line2: formData.address_line2,
          city: formData.city,
          postcode: formData.postcode,
          country: formData.country,
          property_id: propertyIdToUpdate
        }
      });

      if (error) {
        console.error('Geocoding error:', error);
        return null;
      }

      if (data?.latitude && data?.longitude) {
        setFormData(prev => ({
          ...prev,
          latitude: data.latitude.toString(),
          longitude: data.longitude.toString()
        }));
        return { latitude: data.latitude, longitude: data.longitude };
      }
      return null;
    } catch (err) {
      console.error('Geocoding failed:', err);
      return null;
    } finally {
      setGeocoding(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.address_line1 || !formData.city) {
      toast.error('Please fill in all required fields');
      return;
    }

    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('org_id')
        .eq('id', user.id)
        .maybeSingle();

      if (profileError) {
        console.error('Profile error:', profileError);
        throw new Error('Failed to fetch user profile. Please make sure you are logged in.');
      }

      if (!profile?.org_id) {
        throw new Error('No organization found for your account. Please sign out and sign back in, or contact support.');
      }

      // Prepare coordinates - use existing if available
      let latitude = formData.latitude ? parseFloat(formData.latitude) : null;
      let longitude = formData.longitude ? parseFloat(formData.longitude) : null;

      if (propertyId) {
        // Update existing property
        const { error } = await supabase
          .from('properties')
          .update({
            address_line1: formData.address_line1,
            address_line2: formData.address_line2 || null,
            city: formData.city,
            postcode: formData.postcode || null,
            country: formData.country || null,
            property_type: formData.property_type,
            bedrooms: formData.bedrooms ? parseInt(formData.bedrooms) : null,
            bathrooms: formData.bathrooms ? parseInt(formData.bathrooms) : null,
            furnishing_status: formData.furnishing_status || null,
            remote_id: formData.remote_id || null,
            uprn: formData.uprn || null,
            latitude,
            longitude,
            notes: formData.notes || null,
          })
          .eq('id', propertyId);

        if (error) throw error;

        // Auto-geocode if no coordinates - await so map updates immediately
        if (!latitude || !longitude) {
          await geocodeAddress(propertyId);
        }

        toast.success('Property updated successfully');
      } else {
        // Create new property
        const { data: newProperty, error } = await supabase
          .from('properties')
          .insert([{
            address_line1: formData.address_line1,
            address_line2: formData.address_line2 || null,
            city: formData.city,
            postcode: formData.postcode || null,
            country: formData.country || null,
            property_type: formData.property_type,
            bedrooms: formData.bedrooms ? parseInt(formData.bedrooms) : null,
            bathrooms: formData.bathrooms ? parseInt(formData.bathrooms) : null,
            furnishing_status: formData.furnishing_status || null,
            remote_id: formData.remote_id || null,
            uprn: formData.uprn || null,
            latitude,
            longitude,
            notes: formData.notes || null,
            org_id: profile.org_id,
          }])
          .select('id')
          .single();

        if (error) throw error;

        // Auto-geocode the new property - await so it appears on the map immediately
        if (newProperty?.id && (!latitude || !longitude)) {
          await geocodeAddress(newProperty.id);
        }

        toast.success('Property created successfully');
      }

      onSuccess();
    } catch (error: any) {
      console.error('Error saving property:', error);
      toast.error(error.message || 'Failed to save property');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="address_line1">
          Address Line 1 <span className="text-destructive">*</span>
        </Label>
        <Input
          id="address_line1"
          value={formData.address_line1}
          onChange={(e) => setFormData({ ...formData, address_line1: e.target.value })}
          placeholder="123 Main Street"
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="address_line2">Address Line 2</Label>
        <Input
          id="address_line2"
          value={formData.address_line2}
          onChange={(e) => setFormData({ ...formData, address_line2: e.target.value })}
          placeholder="Apartment 4B"
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="city">
            City <span className="text-destructive">*</span>
          </Label>
          <Input
            id="city"
            value={formData.city}
            onChange={(e) => setFormData({ ...formData, city: e.target.value })}
            placeholder="London"
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="postcode">Postcode</Label>
          <Input
            id="postcode"
            value={formData.postcode}
            onChange={(e) => setFormData({ ...formData, postcode: e.target.value })}
            placeholder="SW1A 1AA"
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="country">Country</Label>
        <Input
          id="country"
          value={formData.country}
          onChange={(e) => setFormData({ ...formData, country: e.target.value })}
          placeholder="United Kingdom"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="property_type">Property Type</Label>
        <Select
          value={formData.property_type}
          onValueChange={(value) => setFormData({ ...formData, property_type: value })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {propertyTypes.map((type) => (
              <SelectItem key={type.value} value={type.value}>
                {type.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="bedrooms">Bedrooms</Label>
          <Input
            id="bedrooms"
            type="number"
            min="0"
            value={formData.bedrooms}
            onChange={(e) => setFormData({ ...formData, bedrooms: e.target.value })}
            placeholder="2"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="bathrooms">Bathrooms</Label>
          <Input
            id="bathrooms"
            type="number"
            min="0"
            step="1"
            value={formData.bathrooms}
            onChange={(e) => setFormData({ ...formData, bathrooms: e.target.value })}
            placeholder="1"
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="furnishing_status">Furnishing Status</Label>
        <Select
          value={formData.furnishing_status}
          onValueChange={(value) => setFormData({ ...formData, furnishing_status: value })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="furnished">Furnished</SelectItem>
            <SelectItem value="unfurnished">Unfurnished</SelectItem>
            <SelectItem value="part_furnished">Part Furnished</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="remote_id">Remote ID</Label>
          <Input
            id="remote_id"
            value={formData.remote_id}
            onChange={(e) => setFormData({ ...formData, remote_id: e.target.value })}
            placeholder="External system reference"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="uprn">UPRN</Label>
          <Input
            id="uprn"
            value={formData.uprn}
            onChange={(e) => setFormData({ ...formData, uprn: e.target.value })}
            placeholder="Unique Property Reference"
          />
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label className="flex items-center gap-2">
            <MapPin className="h-4 w-4" />
            Location Coordinates
          </Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => geocodeAddress()}
            disabled={geocoding || !formData.address_line1 || !formData.city}
          >
            {geocoding ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Detecting...
              </>
            ) : (
              <>
                <MapPin className="h-4 w-4 mr-2" />
                Detect Location
              </>
            )}
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Input
            id="latitude"
            type="number"
            step="any"
            value={formData.latitude}
            onChange={(e) => setFormData({ ...formData, latitude: e.target.value })}
            placeholder="Latitude"
          />
          <Input
            id="longitude"
            type="number"
            step="any"
            value={formData.longitude}
            onChange={(e) => setFormData({ ...formData, longitude: e.target.value })}
            placeholder="Longitude"
          />
        </div>
        {formData.latitude && formData.longitude && (
          <p className="text-xs text-green-600">
            ✓ Location detected: {formData.latitude}, {formData.longitude}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="notes">Notes</Label>
        <Textarea
          id="notes"
          value={formData.notes}
          onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
          placeholder="Additional property information..."
          rows={3}
        />
      </div>

      <div className="flex justify-end gap-2 pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>
          Cancel
        </Button>
        <Button type="submit" disabled={loading}>
          {loading ? 'Saving...' : propertyId ? 'Update Property' : 'Create Property'}
        </Button>
      </div>
    </form>
  );
};
