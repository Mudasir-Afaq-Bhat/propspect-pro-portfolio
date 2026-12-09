import { useEffect, useState, useRef } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { MapPin, Building2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';

interface Property {
  id: string;
  address_line1: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
}

interface PropertyMapViewProps {
  properties?: Property[];
}

export function PropertyMapView({ properties: propProperties }: PropertyMapViewProps) {
  const [internalProperties, setInternalProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(!propProperties);
  const [mapboxToken, setMapboxToken] = useState<string | null>(null);
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<mapboxgl.Marker[]>([]);
  const navigate = useNavigate();

  // Use provided properties or load from database
  const properties = (propProperties || internalProperties).filter(
    (p): p is Property & { latitude: number; longitude: number } => 
      p.latitude !== null && p.longitude !== null
  );

  useEffect(() => {
    fetchMapboxToken();
    // Only load from database if no properties are provided
    if (!propProperties) {
      loadProperties();
    }
  }, [propProperties]);

  const fetchMapboxToken = async () => {
    try {
      const { data, error } = await supabase.functions.invoke('get-mapbox-token');
      if (error) throw error;
      if (data?.token) {
        setMapboxToken(data.token);
      }
    } catch (error) {
      console.error('Error fetching Mapbox token:', error);
    }
  };

  const loadProperties = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profileData } = await supabase
        .from('profiles')
        .select('org_id')
        .eq('id', user.id)
        .single();

      if (!profileData?.org_id) return;

      const { data } = await supabase
        .from('properties')
        .select('id, address_line1, city, latitude, longitude')
        .eq('org_id', profileData.org_id)
        .not('latitude', 'is', null)
        .not('longitude', 'is', null);

      if (data) {
        setInternalProperties(data as Property[]);
      }
    } catch (error) {
      console.error('Error loading properties:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!mapContainer.current || !mapboxToken || properties.length === 0 || map.current) return;

    mapboxgl.accessToken = mapboxToken;

    // Calculate center from properties
    const avgLat = properties.reduce((sum, p) => sum + p.latitude, 0) / properties.length;
    const avgLng = properties.reduce((sum, p) => sum + p.longitude, 0) / properties.length;

    map.current = new mapboxgl.Map({
      container: mapContainer.current,
      style: 'mapbox://styles/mapbox/light-v11',
      center: [avgLng, avgLat],
      zoom: 10,
    });

    map.current.addControl(new mapboxgl.NavigationControl(), 'top-right');

    // Add markers for each property
    properties.forEach((property) => {
      const popup = new mapboxgl.Popup({ offset: 25 }).setHTML(
        `<div class="p-2">
          <h3 class="font-semibold text-sm">${property.address_line1}</h3>
          <p class="text-xs text-gray-600">${property.city}</p>
        </div>`
      );

      const marker = new mapboxgl.Marker({ color: '#3b82f6' })
        .setLngLat([property.longitude, property.latitude])
        .setPopup(popup)
        .addTo(map.current!);

      marker.getElement().addEventListener('click', () => {
        navigate(`/properties/${property.id}`);
      });

      markersRef.current.push(marker);
    });

    // Fit bounds to show all markers
    if (properties.length > 1) {
      const bounds = new mapboxgl.LngLatBounds();
      properties.forEach((property) => {
        bounds.extend([property.longitude, property.latitude]);
      });
      map.current.fitBounds(bounds, { padding: 50 });
    }

    return () => {
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      map.current?.remove();
      map.current = null;
    };
  }, [mapboxToken, properties, navigate]);

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Property Map</CardTitle>
          <CardDescription>View your properties on a map</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="animate-pulse space-y-4">
            <div className="h-[400px] bg-muted rounded-lg"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-primary" />
              Property Map
            </CardTitle>
            <CardDescription>
              {properties.length} properties with location data
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {properties.length === 0 ? (
          <div className="text-center py-12 space-y-4">
            <MapPin className="h-12 w-12 mx-auto text-muted-foreground" />
            <div>
              <h3 className="font-semibold mb-1">No properties with location data</h3>
              <p className="text-sm text-muted-foreground">
                Add latitude and longitude to properties to see them on the map
              </p>
            </div>
          </div>
        ) : !mapboxToken ? (
          <div className="rounded-lg border border-border bg-muted/50 p-8 text-center">
            <MapPin className="h-12 w-12 mx-auto mb-4 text-primary" />
            <h3 className="font-semibold mb-2">Mapbox Token Required</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Please configure your Mapbox public token in the backend settings
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div
              ref={mapContainer}
              className="h-[400px] rounded-lg border border-border overflow-hidden"
            />

            <div className="space-y-2">
              <h4 className="font-semibold text-sm">Properties:</h4>
              <div className="space-y-2 max-h-[200px] overflow-y-auto">
                {properties.map((property) => (
                  <div
                    key={property.id}
                    className="flex items-center justify-between p-3 rounded-lg border border-border hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <Building2 className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="font-medium text-sm">{property.address_line1}</p>
                        <p className="text-xs text-muted-foreground">{property.city}</p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => navigate(`/properties/${property.id}`)}
                    >
                      View
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
