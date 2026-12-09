import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface GeocodeRequest {
  address_line1?: string;
  address_line2?: string;
  city?: string;
  postcode?: string;
  country?: string;
  property_id?: string; // If provided, will update the property with coordinates
  address?: string; // Simple address string (alternative to address_line1 + city)
}

interface GeocodeResult {
  latitude: number;
  longitude: number;
  normalized_address: string;
  cached: boolean;
}

// Create a hash of the address for caching
function hashAddress(address: string): string {
  // Simple hash - normalize the address first
  const normalized = address.toLowerCase().replace(/[^a-z0-9]/g, '');
  return normalized;
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const mapboxToken = Deno.env.get('MAPBOX_PUBLIC_TOKEN');
    if (!mapboxToken) {
      console.error('MAPBOX_PUBLIC_TOKEN not configured');
      throw new Error('Geocoding service not configured');
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const body: GeocodeRequest = await req.json();
    console.log('Geocode request:', body);

    let fullAddress: string;

    // Support both simple address string and structured address
    if (body.address) {
      fullAddress = body.address;
    } else if (body.address_line1 && body.city) {
      const addressParts = [
        body.address_line1,
        body.address_line2,
        body.city,
        body.postcode,
        body.country || 'United Kingdom'
      ].filter(Boolean);
      fullAddress = addressParts.join(', ');
    } else {
      throw new Error('Either address or (address_line1 and city) are required');
    }
    const addressHash = hashAddress(fullAddress);
    
    console.log('Full address:', fullAddress);
    console.log('Address hash:', addressHash);

    // Check cache first
    const { data: cached, error: cacheError } = await supabase
      .from('geocode_cache')
      .select('latitude, longitude, normalized_address')
      .eq('address_hash', addressHash)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle();

    if (cacheError) {
      console.error('Cache lookup error:', cacheError);
    }

    let result: GeocodeResult;

    if (cached) {
      console.log('Cache hit for address:', fullAddress);
      result = {
        latitude: cached.latitude,
        longitude: cached.longitude,
        normalized_address: cached.normalized_address,
        cached: true
      };
    } else {
      console.log('Cache miss, calling Mapbox API');
      
      // Call Mapbox Geocoding API
      const encodedAddress = encodeURIComponent(fullAddress);
      const mapboxUrl = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodedAddress}.json?access_token=${mapboxToken}&limit=1`;
      
      const mapboxResponse = await fetch(mapboxUrl);
      
      if (!mapboxResponse.ok) {
        const errorText = await mapboxResponse.text();
        console.error('Mapbox API error:', mapboxResponse.status, errorText);
        throw new Error(`Geocoding failed: ${mapboxResponse.status}`);
      }

      const mapboxData = await mapboxResponse.json();
      console.log('Mapbox response features count:', mapboxData.features?.length);

      if (!mapboxData.features || mapboxData.features.length === 0) {
        throw new Error('Address not found');
      }

      const feature = mapboxData.features[0];
      const [longitude, latitude] = feature.center;
      const normalizedAddress = feature.place_name;

      console.log('Geocoded coordinates:', { latitude, longitude });

      // Store in cache
      const { error: insertError } = await supabase
        .from('geocode_cache')
        .upsert({
          address_hash: addressHash,
          normalized_address: normalizedAddress,
          latitude,
          longitude,
          provider: 'mapbox',
          expires_at: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString() // 1 year
        }, {
          onConflict: 'address_hash'
        });

      if (insertError) {
        console.error('Cache insert error:', insertError);
        // Don't throw - caching failure shouldn't break the request
      }

      result = {
        latitude,
        longitude,
        normalized_address: normalizedAddress,
        cached: false
      };
    }

    // If property_id is provided, update the property with coordinates
    if (body.property_id) {
      console.log('Updating property with coordinates:', body.property_id);
      
      const { error: updateError } = await supabase
        .from('properties')
        .update({
          latitude: result.latitude,
          longitude: result.longitude
        })
        .eq('id', body.property_id);

      if (updateError) {
        console.error('Property update error:', updateError);
        // Don't throw - property update failure shouldn't break the response
      } else {
        console.log('Property updated successfully');
      }
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200
    });

  } catch (error: unknown) {
    console.error('Geocode error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Geocoding failed';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400 
      }
    );
  }
});
