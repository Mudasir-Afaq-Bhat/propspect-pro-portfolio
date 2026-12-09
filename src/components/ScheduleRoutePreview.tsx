import { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Route } from 'lucide-react';
// Note: Map icon removed to avoid conflict with JavaScript Map

interface ScheduledStop {
  property_id: string;
  property_address: string;
  property_city: string;
  latitude: number;
  longitude: number;
  clerk_id: string;
  clerk_name: string;
  start_time: string;
  sequence_index: number;
  drive_minutes_from_previous: number;
}

interface ScheduleRoutePreviewProps {
  scheduledStops: ScheduledStop[];
  clerks: Array<{ id: string; name: string }>;
}

// Generate distinct colors for each clerk
const clerkColors = [
  '#3B82F6', // blue
  '#10B981', // green
  '#F59E0B', // amber
  '#EF4444', // red
  '#8B5CF6', // violet
  '#EC4899', // pink
  '#06B6D4', // cyan
  '#84CC16', // lime
];

export function ScheduleRoutePreview({ scheduledStops, clerks }: ScheduleRoutePreviewProps) {
  const [mapboxToken, setMapboxToken] = useState<string | null>(null);
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<mapboxgl.Marker[]>([]);

  useEffect(() => {
    fetchMapboxToken();
  }, []);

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

  useEffect(() => {
    if (!mapboxToken || !mapContainer.current || scheduledStops.length === 0) return;

    mapboxgl.accessToken = mapboxToken;

    // Clean up previous map
    if (map.current) {
      map.current.remove();
      map.current = null;
    }

    // Clear markers
    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];

    // Calculate bounds
    const bounds = new mapboxgl.LngLatBounds();
    scheduledStops.forEach(stop => {
      bounds.extend([stop.longitude, stop.latitude]);
    });

    // Create map
    map.current = new mapboxgl.Map({
      container: mapContainer.current,
      style: 'mapbox://styles/mapbox/streets-v12',
      bounds: bounds,
      fitBoundsOptions: { padding: 50 },
    });

    map.current.addControl(new mapboxgl.NavigationControl(), 'top-right');

    map.current.on('load', () => {
      if (!map.current) return;

      // Group stops by clerk
      const clerkStops = new Map<string, ScheduledStop[]>();
      scheduledStops.forEach(stop => {
        const existing = clerkStops.get(stop.clerk_id) || [];
        existing.push(stop);
        clerkStops.set(stop.clerk_id, existing);
      });

      // Add routes and markers for each clerk
      let clerkIndex = 0;
      clerkStops.forEach((stops, clerkId) => {
        const color = clerkColors[clerkIndex % clerkColors.length];
        const clerkName = clerks.find(c => c.id === clerkId)?.name || 'Unknown';

        // Sort stops by sequence
        const sortedStops = stops.sort((a, b) => a.sequence_index - b.sequence_index);

        // Create route line
        if (sortedStops.length > 1) {
          const coordinates = sortedStops.map(s => [s.longitude, s.latitude]);
          
          map.current!.addSource(`route-${clerkId}`, {
            type: 'geojson',
            data: {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'LineString',
                coordinates,
              },
            },
          });

          map.current!.addLayer({
            id: `route-line-${clerkId}`,
            type: 'line',
            source: `route-${clerkId}`,
            layout: {
              'line-join': 'round',
              'line-cap': 'round',
            },
            paint: {
              'line-color': color,
              'line-width': 3,
              'line-opacity': 0.8,
            },
          });
        }

        // Add markers for each stop
        sortedStops.forEach((stop, index) => {
          const el = document.createElement('div');
          el.className = 'flex items-center justify-center w-8 h-8 rounded-full text-white font-bold text-sm shadow-lg';
          el.style.backgroundColor = color;
          el.textContent = (index + 1).toString();

          const popup = new mapboxgl.Popup({ offset: 25 }).setHTML(`
            <div class="p-2">
              <div class="font-medium">${stop.property_address}</div>
              <div class="text-sm text-gray-500">${stop.property_city}</div>
              <div class="text-xs mt-1">
                <span class="font-medium">${clerkName}</span> - Stop #${index + 1}
              </div>
              <div class="text-xs text-gray-400">
                ${new Date(stop.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                ${stop.drive_minutes_from_previous > 0 ? `(${stop.drive_minutes_from_previous} min travel)` : ''}
              </div>
            </div>
          `);

          const marker = new mapboxgl.Marker({ element: el })
            .setLngLat([stop.longitude, stop.latitude])
            .setPopup(popup)
            .addTo(map.current!);

          markersRef.current.push(marker);
        });

        clerkIndex++;
      });
    });

    return () => {
      markersRef.current.forEach(m => m.remove());
      if (map.current) {
        map.current.remove();
        map.current = null;
      }
    };
  }, [mapboxToken, scheduledStops, clerks]);

  if (scheduledStops.length === 0) {
    return null;
  }

  // Generate legend
  const clerkStopsMap = new Map<string, number>();
  scheduledStops.forEach(stop => {
    clerkStopsMap.set(stop.clerk_id, (clerkStopsMap.get(stop.clerk_id) || 0) + 1);
  });

  return (
    <Card>
      <CardHeader className="py-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <Route className="h-4 w-4" />
          Route Preview
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div ref={mapContainer} className="h-[250px] w-full rounded-b-lg" />
        {/* Legend */}
        <div className="p-3 border-t flex flex-wrap gap-3 text-xs">
          {Array.from(clerkStopsMap.entries()).map(([clerkId, count], index) => {
            const clerkName = clerks.find(c => c.id === clerkId)?.name || 'Unknown';
            const color = clerkColors[index % clerkColors.length];
            return (
              <div key={clerkId} className="flex items-center gap-1.5">
                <div 
                  className="w-3 h-3 rounded-full" 
                  style={{ backgroundColor: color }}
                />
                <span>{clerkName} ({count} stops)</span>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
