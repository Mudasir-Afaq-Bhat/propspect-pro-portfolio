import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface Location {
  latitude: number;
  longitude: number;
}

interface RouteMatrixRequest {
  origins: Location[];
  destinations: Location[];
  transport_mode: 'DRIVE' | 'TRANSIT' | 'WALK' | 'BICYCLE';
  org_id: string;
}

interface RouteMatrixElement {
  originIndex: number;
  destinationIndex: number;
  duration_minutes: number;
  distance_meters: number;
  status: 'OK' | 'FAILED';
}

interface RouteMatrixResponse {
  elements: RouteMatrixElement[];
  source: 'google' | 'haversine';
}

// Haversine fallback
function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function estimateTravelMinutes(lat1: number, lon1: number, lat2: number, lon2: number, mode: string): number {
  const distance = haversineDistance(lat1, lon1, lat2, lon2);
  
  // Use realistic urban speeds (much slower than open road)
  // and apply a 1.4x multiplier for actual road distance vs straight line
  const roadDistanceMultiplier = 1.4;
  const actualDistance = distance * roadDistanceMultiplier;
  
  // Urban average speeds (km/h) - accounts for traffic, lights, parking
  const speeds: Record<string, number> = {
    'DRIVE': 20,    // Urban driving with traffic, parking time
    'TRANSIT': 15,  // Including walk to stop, waiting, transfers
    'BICYCLE': 12,  // Urban cycling with stops
    'WALK': 4.5,    // Average walking speed
  };
  
  // Minimum travel times (minutes) - accounts for getting ready, finding parking, etc.
  const minimumTimes: Record<string, number> = {
    'DRIVE': 10,    // Minimum 10 mins for any drive (parking, etc.)
    'TRANSIT': 15,  // Minimum 15 mins for transit (waiting, walking to stop)
    'BICYCLE': 8,   // Minimum 8 mins for cycling
    'WALK': 5,      // Minimum 5 mins walk
  };
  
  const avgSpeedKmh = speeds[mode] || 20;
  const minTime = minimumTimes[mode] || 10;
  
  const calculatedTime = (actualDistance / avgSpeedKmh) * 60;
  
  // Return the greater of calculated time or minimum time
  return Math.round(Math.max(calculatedTime, minTime));
}

function computeHaversineFallback(origins: Location[], destinations: Location[], mode: string): RouteMatrixElement[] {
  const elements: RouteMatrixElement[] = [];
  
  for (let i = 0; i < origins.length; i++) {
    for (let j = 0; j < destinations.length; j++) {
      const distance = haversineDistance(
        origins[i].latitude, origins[i].longitude,
        destinations[j].latitude, destinations[j].longitude
      );
      const duration = estimateTravelMinutes(
        origins[i].latitude, origins[i].longitude,
        destinations[j].latitude, destinations[j].longitude,
        mode
      );
      
      elements.push({
        originIndex: i,
        destinationIndex: j,
        duration_minutes: duration,
        distance_meters: Math.round(distance * 1000),
        status: 'OK',
      });
    }
  }
  
  return elements;
}

async function callGoogleRoutesAPI(
  origins: Location[], 
  destinations: Location[], 
  mode: string,
  apiKey: string
): Promise<RouteMatrixElement[]> {
  // Convert transport mode to Google's format
  const travelMode = mode === 'TRANSIT' ? 'TRANSIT' : 
                     mode === 'BICYCLE' ? 'BICYCLE' : 
                     mode === 'WALK' ? 'WALK' : 'DRIVE';
  
  const requestBody = {
    origins: origins.map(loc => ({
      waypoint: {
        location: {
          latLng: {
            latitude: loc.latitude,
            longitude: loc.longitude,
          }
        }
      }
    })),
    destinations: destinations.map(loc => ({
      waypoint: {
        location: {
          latLng: {
            latitude: loc.latitude,
            longitude: loc.longitude,
          }
        }
      }
    })),
    travelMode,
    routingPreference: travelMode === 'DRIVE' ? 'TRAFFIC_AWARE' : undefined,
  };

  console.log(`Calling Google Routes API with ${origins.length} origins x ${destinations.length} destinations`);

  const response = await fetch(
    'https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'originIndex,destinationIndex,duration,distanceMeters,status',
      },
      body: JSON.stringify(requestBody),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Google Routes API error:', response.status, errorText);
    throw new Error(`Google Routes API error: ${response.status}`);
  }

  // Google returns newline-delimited JSON
  const text = await response.text();
  const lines = text.split('\n').filter(line => line.trim());
  
  const elements: RouteMatrixElement[] = [];
  
  for (const line of lines) {
    try {
      const element = JSON.parse(line);
      elements.push({
        originIndex: element.originIndex || 0,
        destinationIndex: element.destinationIndex || 0,
        duration_minutes: element.duration ? Math.round(parseInt(element.duration.replace('s', '')) / 60) : 0,
        distance_meters: element.distanceMeters || 0,
        status: element.status?.code === 'OK' || !element.status ? 'OK' : 'FAILED',
      });
    } catch (e) {
      console.warn('Failed to parse element:', line, e);
    }
  }

  console.log(`Google Routes API returned ${elements.length} elements`);
  return elements;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const googleApiKey = Deno.env.get('GOOGLE_ROUTES_API_KEY');
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // 1. Validate authentication
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      console.error('No authorization header provided');
      return new Response(
        JSON.stringify({ error: 'Authentication required' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 }
      );
    }

    // 2. Create authenticated client to verify user
    const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } }
    });

    const { data: { user }, error: authError } = await supabaseAuth.auth.getUser();
    if (authError || !user) {
      console.error('Auth error:', authError);
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 }
      );
    }

    console.log('User authenticated:', user.id);

    const body: RouteMatrixRequest = await req.json();
    const { origins, destinations, transport_mode, org_id } = body;

    // 3. Verify user belongs to the organization
    const { data: profile, error: profileError } = await supabaseAuth
      .from('profiles')
      .select('org_id')
      .eq('id', user.id)
      .single();

    if (profileError || !profile) {
      console.error('Profile lookup error:', profileError);
      return new Response(
        JSON.stringify({ error: 'User profile not found' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 403 }
      );
    }

    if (profile.org_id !== org_id) {
      console.error('Org mismatch: user org', profile.org_id, 'requested org', org_id);
      return new Response(
        JSON.stringify({ error: 'Access denied: organization mismatch' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 403 }
      );
    }

    console.log('Authorization verified for org:', org_id);
    console.log(`Route matrix request: ${origins.length} origins, ${destinations.length} destinations, mode: ${transport_mode}`);

    // Validate inputs
    if (!origins?.length || !destinations?.length) {
      throw new Error('Origins and destinations are required');
    }

    // Limit matrix size to prevent excessive API costs
    const maxElements = 100;
    const totalElements = origins.length * destinations.length;
    if (totalElements > maxElements) {
      throw new Error(`Matrix size ${totalElements} exceeds maximum ${maxElements} elements`);
    }

    // 4. Use service role client for cache operations
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    let elements: RouteMatrixElement[];
    let source: 'google' | 'haversine';

    // Check cache first
    const cacheKey = JSON.stringify({ origins, destinations, transport_mode });
    const cacheHash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cacheKey));
    const cacheId = Array.from(new Uint8Array(cacheHash)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);

    const { data: cachedResult } = await supabase
      .from('route_matrix_cache')
      .select('elements, source')
      .eq('cache_id', cacheId)
      .gt('expires_at', new Date().toISOString())
      .single();

    if (cachedResult) {
      console.log('Using cached route matrix');
      elements = cachedResult.elements;
      source = cachedResult.source;
    } else if (googleApiKey) {
      try {
        elements = await callGoogleRoutesAPI(origins, destinations, transport_mode, googleApiKey);
        source = 'google';

        // Cache for 24 hours
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
        await supabase
          .from('route_matrix_cache')
          .upsert({
            cache_id: cacheId,
            org_id,
            elements,
            source,
            expires_at: expiresAt,
          }, { onConflict: 'cache_id' });

      } catch (googleError) {
        console.warn('Google Routes API failed, using Haversine fallback:', googleError);
        elements = computeHaversineFallback(origins, destinations, transport_mode);
        source = 'haversine';
      }
    } else {
      console.log('No Google API key, using Haversine fallback');
      elements = computeHaversineFallback(origins, destinations, transport_mode);
      source = 'haversine';
    }

    const response: RouteMatrixResponse = { elements, source };

    return new Response(JSON.stringify(response), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });

  } catch (error: unknown) {
    console.error('Route matrix error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Route matrix computation failed';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
    );
  }
});
