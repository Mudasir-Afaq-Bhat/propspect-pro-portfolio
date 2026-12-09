import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { Loader2, Car, Train, Bike, Footprints, Globe } from 'lucide-react';
import { ClerkLocationsEditor } from './ClerkLocationsEditor';
import { ProfilePictureUpload } from './ProfilePictureUpload';

const languages = [
  { code: 'en', name: 'English', flag: '🇬🇧' },
  { code: 'el', name: 'Ελληνικά', flag: '🇬🇷' },
  { code: 'tr', name: 'Türkçe', flag: '🇹🇷' },
  { code: 'fr', name: 'Français', flag: '🇫🇷' },
  { code: 'de', name: 'Deutsch', flag: '🇩🇪' },
  { code: 'it', name: 'Italiano', flag: '🇮🇹' },
  { code: 'es', name: 'Español', flag: '🇪🇸' },
];

export const ProfileSettings = () => {
  const { i18n } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [profile, setProfile] = useState({
    name: '',
    surname: '',
    email: ''
  });
  const [transportMode, setTransportMode] = useState<string>('DRIVE');

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      setUserId(user.id);

      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (error) throw error;
      
      if (data) {
        setProfile({
          name: data.name || '',
          surname: data.surname || '',
          email: data.email || ''
        });
        setAvatarUrl(data.avatar_url);
      }

      // Load clerk settings for transport preference
      const { data: clerkSettings } = await supabase
        .from('clerk_settings' as any)
        .select('preferred_transport_mode')
        .eq('user_id', user.id)
        .single();

      if (clerkSettings) {
        setTransportMode((clerkSettings as any).preferred_transport_mode || 'DRIVE');
      }
    } catch (error: any) {
      console.error('Error loading profile:', error);
      toast.error('Failed to load profile');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveProfile = async () => {
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      // Update profile
      const { error } = await supabase
        .from('profiles')
        .update({
          name: profile.name,
          surname: profile.surname
        })
        .eq('id', user.id);

      if (error) throw error;

      // Get org_id from profile
      const { data: profileData } = await supabase
        .from('profiles')
        .select('org_id')
        .eq('id', user.id)
        .single();

      if (profileData?.org_id) {
        // Upsert clerk settings for transport preference
        const { error: settingsError } = await supabase
          .from('clerk_settings' as any)
          .upsert({
            user_id: user.id,
            org_id: profileData.org_id,
            preferred_transport_mode: transportMode,
          }, {
            onConflict: 'user_id'
          });

        if (settingsError) {
          console.error('Error saving transport preference:', settingsError);
        }
      }
      
      toast.success('Profile updated successfully');
    } catch (error: any) {
      console.error('Error updating profile:', error);
      toast.error(error.message || 'Failed to update profile');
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
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Profile Settings</CardTitle>
          <CardDescription>
            Manage your personal information and preferences
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Profile Picture Section */}
          {userId && (
            <div className="flex justify-center pb-4 border-b">
              <ProfilePictureUpload
                userId={userId}
                currentAvatarUrl={avatarUrl}
                userName={`${profile.name} ${profile.surname || ''}`}
                onAvatarUpdate={setAvatarUrl}
              />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              type="text"
              value={profile.name}
              onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              placeholder="Enter your name"
            />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="surname">Surname</Label>
            <Input
              id="surname"
              type="text"
              value={profile.surname}
              onChange={(e) => setProfile({ ...profile, surname: e.target.value })}
              placeholder="Enter your surname"
            />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              value={profile.email}
              disabled
              className="bg-muted"
            />
            <p className="text-xs text-muted-foreground">
              Email cannot be changed
            </p>
          </div>

          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Globe className="h-4 w-4" />
              Language
            </Label>
            <Select value={i18n.language} onValueChange={(lng) => i18n.changeLanguage(lng)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {languages.map((lang) => (
                  <SelectItem key={lang.code} value={lang.code}>
                    <span className="flex items-center gap-2">
                      <span>{lang.flag}</span>
                      <span>{lang.name}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Choose your preferred interface language
            </p>
          </div>

          <div className="space-y-3">
            <Label>Preferred Transport Mode</Label>
            <p className="text-xs text-muted-foreground">
              This affects travel time calculations when you're assigned to inspections
            </p>
            <RadioGroup
              value={transportMode}
              onValueChange={setTransportMode}
              className="grid grid-cols-2 gap-2"
            >
              <div className="flex items-center space-x-2 p-3 border rounded-md hover:bg-muted cursor-pointer">
                <RadioGroupItem value="DRIVE" id="profile_transport_drive" />
                <Car className="h-4 w-4" />
                <Label htmlFor="profile_transport_drive" className="cursor-pointer">Driving</Label>
              </div>
              <div className="flex items-center space-x-2 p-3 border rounded-md hover:bg-muted cursor-pointer">
                <RadioGroupItem value="TRANSIT" id="profile_transport_transit" />
                <Train className="h-4 w-4" />
                <Label htmlFor="profile_transport_transit" className="cursor-pointer">Public Transit</Label>
              </div>
              <div className="flex items-center space-x-2 p-3 border rounded-md hover:bg-muted cursor-pointer">
                <RadioGroupItem value="BICYCLE" id="profile_transport_bicycle" />
                <Bike className="h-4 w-4" />
                <Label htmlFor="profile_transport_bicycle" className="cursor-pointer">Cycling</Label>
              </div>
              <div className="flex items-center space-x-2 p-3 border rounded-md hover:bg-muted cursor-pointer">
                <RadioGroupItem value="WALK" id="profile_transport_walk" />
                <Footprints className="h-4 w-4" />
                <Label htmlFor="profile_transport_walk" className="cursor-pointer">Walking</Label>
              </div>
            </RadioGroup>
          </div>

          <Button 
            onClick={handleSaveProfile} 
            disabled={saving}
            className="w-full"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              'Save Changes'
            )}
          </Button>
        </CardContent>
      </Card>

      <ClerkLocationsEditor />
    </div>
  );
};
