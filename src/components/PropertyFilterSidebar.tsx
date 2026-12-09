import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Filter, X, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

export interface PropertyFilters {
  bedrooms?: number;
  bathrooms?: number;
  propertyType?: string;
  furnishingStatus?: string;
  tags?: string[];
  remoteId?: string;
  uprn?: string;
  minBedrooms?: number;
  maxBedrooms?: number;
  city?: string;
}

interface FilterSegment {
  id: string;
  name: string;
  filters: PropertyFilters;
}

interface PropertyFilterSidebarProps {
  filters: PropertyFilters;
  onFiltersChange: (filters: PropertyFilters) => void;
  availableTags: string[];
  availableCities?: string[];
}

export function PropertyFilterSidebar({ filters, onFiltersChange, availableTags, availableCities = [] }: PropertyFilterSidebarProps) {
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [segmentName, setSegmentName] = useState('');
  const [savedSegments, setSavedSegments] = useState<FilterSegment[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadSavedSegments();
  }, []);

  const loadSavedSegments = async () => {
    try {
      const { data, error } = await supabase
        .from('property_filter_segments')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      
      // Cast filters from Json to PropertyFilters
      const segments = (data || []).map(segment => ({
        id: segment.id,
        name: segment.name,
        filters: segment.filters as PropertyFilters
      }));
      
      setSavedSegments(segments);
    } catch (error: any) {
      console.error('Error loading filter segments:', error);
    }
  };

  const handleSaveSegment = async () => {
    if (!segmentName.trim()) {
      toast.error('Please enter a name for the filter segment');
      return;
    }

    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: profile } = await supabase
        .from('profiles')
        .select('org_id')
        .eq('id', user.id)
        .single();

      if (!profile?.org_id) throw new Error('No organization found');

      const { error } = await supabase
        .from('property_filter_segments')
        .insert([{
          name: segmentName,
          filters: filters as any,
          user_id: user.id,
          org_id: profile.org_id
        }]);

      if (error) throw error;

      toast.success('Filter segment saved');
      setSaveDialogOpen(false);
      setSegmentName('');
      loadSavedSegments();
    } catch (error: any) {
      console.error('Error saving filter segment:', error);
      toast.error('Failed to save filter segment');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadSegment = (segment: FilterSegment) => {
    onFiltersChange(segment.filters);
    toast.success(`Loaded filter: ${segment.name}`);
  };

  const handleDeleteSegment = async (id: string) => {
    try {
      const { error } = await supabase
        .from('property_filter_segments')
        .delete()
        .eq('id', id);

      if (error) throw error;

      toast.success('Filter segment deleted');
      loadSavedSegments();
    } catch (error: any) {
      console.error('Error deleting filter segment:', error);
      toast.error('Failed to delete filter segment');
    }
  };

  const handleClearFilters = () => {
    onFiltersChange({});
  };

  const activeFilterCount = Object.keys(filters).length;

  return (
    <Card className="h-fit">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Filter className="h-5 w-5" />
            Filters
            {activeFilterCount > 0 && (
              <Badge variant="secondary">{activeFilterCount}</Badge>
            )}
          </CardTitle>
          <div className="flex gap-2">
            {activeFilterCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleClearFilters}
              >
                <X className="h-4 w-4" />
              </Button>
            )}
            <Dialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="ghost" size="sm" disabled={activeFilterCount === 0}>
                  <Save className="h-4 w-4" />
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Save Filter Segment</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label>Segment Name</Label>
                    <Input
                      placeholder="e.g., 2-Bed Furnished"
                      value={segmentName}
                      onChange={(e) => setSegmentName(e.target.value)}
                    />
                  </div>
                  <Button onClick={handleSaveSegment} className="w-full" disabled={loading}>
                    {loading ? 'Saving...' : 'Save Segment'}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Saved Segments */}
        {savedSegments.length > 0 && (
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">SAVED SEGMENTS</Label>
            <ScrollArea className="h-[100px]">
              <div className="space-y-2">
                {savedSegments.map((segment) => (
                  <div key={segment.id} className="flex items-center justify-between gap-2 p-2 border rounded-md hover:bg-accent">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="flex-1 justify-start"
                      onClick={() => handleLoadSegment(segment)}
                    >
                      {segment.name}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteSegment(segment.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        )}

        {/* City Filter */}
        {availableCities.length > 0 && (
          <div className="space-y-2">
            <Label>City</Label>
            <Select
              value={filters.city || 'all'}
              onValueChange={(value) => onFiltersChange({
                ...filters,
                city: value === 'all' ? undefined : value
              })}
            >
              <SelectTrigger>
                <SelectValue placeholder="All cities" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Cities</SelectItem>
                {availableCities.map((city) => (
                  <SelectItem key={city} value={city}>{city}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {/* Bedrooms Filter */}
        <div className="space-y-2">
          <Label>Bedrooms</Label>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Input
                type="number"
                placeholder="Min"
                min="0"
                value={filters.minBedrooms || ''}
                onChange={(e) => onFiltersChange({
                  ...filters,
                  minBedrooms: e.target.value ? parseInt(e.target.value) : undefined
                })}
              />
            </div>
            <div>
              <Input
                type="number"
                placeholder="Max"
                min="0"
                value={filters.maxBedrooms || ''}
                onChange={(e) => onFiltersChange({
                  ...filters,
                  maxBedrooms: e.target.value ? parseInt(e.target.value) : undefined
                })}
              />
            </div>
          </div>
        </div>

        {/* Property Type */}
        <div className="space-y-2">
          <Label>Property Type</Label>
          <Select
            value={filters.propertyType || 'all'}
            onValueChange={(value) => onFiltersChange({
              ...filters,
              propertyType: value === 'all' ? undefined : value
            })}
          >
            <SelectTrigger>
              <SelectValue placeholder="All types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="apartment">Apartment</SelectItem>
              <SelectItem value="house">House</SelectItem>
              <SelectItem value="studio">Studio</SelectItem>
              <SelectItem value="villa">Villa</SelectItem>
              <SelectItem value="commercial">Commercial</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Furnishing Status */}
        <div className="space-y-2">
          <Label>Furnishing Status</Label>
          <Select
            value={filters.furnishingStatus || 'all'}
            onValueChange={(value) => onFiltersChange({
              ...filters,
              furnishingStatus: value === 'all' ? undefined : value
            })}
          >
            <SelectTrigger>
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="furnished">Furnished (FUR)</SelectItem>
              <SelectItem value="unfurnished">Unfurnished (UNF)</SelectItem>
              <SelectItem value="part_furnished">Part Furnished (PAR)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Tags */}
        {availableTags.length > 0 && (
          <div className="space-y-2">
            <Label>Tags</Label>
            <ScrollArea className="h-[120px] border rounded-md p-2">
              <div className="space-y-2">
                {availableTags.map((tag) => (
                  <div key={tag} className="flex items-center space-x-2">
                    <Checkbox
                      id={`tag-${tag}`}
                      checked={filters.tags?.includes(tag)}
                      onCheckedChange={(checked) => {
                        const currentTags = filters.tags || [];
                        onFiltersChange({
                          ...filters,
                          tags: checked
                            ? [...currentTags, tag]
                            : currentTags.filter(t => t !== tag)
                        });
                      }}
                    />
                    <label
                      htmlFor={`tag-${tag}`}
                      className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                    >
                      {tag}
                    </label>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        )}

        {/* Remote ID */}
        <div className="space-y-2">
          <Label>Remote ID</Label>
          <Input
            placeholder="Search by remote ID..."
            value={filters.remoteId || ''}
            onChange={(e) => onFiltersChange({
              ...filters,
              remoteId: e.target.value || undefined
            })}
          />
        </div>

        {/* UPRN */}
        <div className="space-y-2">
          <Label>UPRN</Label>
          <Input
            placeholder="Search by UPRN..."
            value={filters.uprn || ''}
            onChange={(e) => onFiltersChange({
              ...filters,
              uprn: e.target.value || undefined
            })}
          />
        </div>
      </CardContent>
    </Card>
  );
}
