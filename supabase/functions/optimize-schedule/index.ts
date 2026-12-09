import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface OptimizeRequest {
  org_id: string;
  start_date: string;
  end_date: string;
  exclude_weekends: boolean;
  report_ids: string[];
  clerk_ids: string[];
  transport_mode?: 'DRIVE' | 'TRANSIT' | 'WALK' | 'BICYCLE';
  constraints: {
    default_service_minutes: number;
    max_visits_per_day: number;
    max_drive_minutes_per_day: number;
    respect_time_windows: boolean;
    optimization_goal: 'minimize_travel' | 'balance_workload' | 'earliest_due';
  };
}

interface RouteMatrixElement {
  originIndex: number;
  destinationIndex: number;
  duration_minutes: number;
  distance_meters: number;
  status: 'OK' | 'FAILED';
}

interface TravelTimeCache {
  get(fromLat: number, fromLng: number, toLat: number, toLng: number): number | undefined;
  set(fromLat: number, fromLng: number, toLat: number, toLng: number, minutes: number): void;
}

interface ReportWithProperty {
  id: string;
  type: string;
  property_id: string;
  property: {
    id: string;
    address_line1: string;
    city: string;
    latitude: number;
    longitude: number;
    estimated_service_minutes: number | null;
    time_window_start: string | null;
    time_window_end: string | null;
  };
}

interface ClerkSettings {
  user_id: string;
  default_start_lat: number | null;
  default_start_lng: number | null;
  max_visits_per_day: number;
  max_drive_minutes_per_day: number;
  working_hours: Record<string, { start: string; end: string }>;
  preferred_transport_mode: string;
  start_location_id: string | null;
}

// Haversine formula to calculate distance between two points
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

// Estimate travel time in minutes using Haversine (fallback)
function estimateTravelMinutesHaversine(lat1: number, lon1: number, lat2: number, lon2: number, mode: string): number {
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

// Create coordinate key for cache
function coordKey(lat1: number, lng1: number, lat2: number, lng2: number): string {
  return `${lat1.toFixed(5)},${lng1.toFixed(5)}->${lat2.toFixed(5)},${lng2.toFixed(5)}`;
}

// Fetch route matrix from Google Routes API
async function fetchRouteMatrix(
  origins: Array<{ latitude: number; longitude: number }>,
  destinations: Array<{ latitude: number; longitude: number }>,
  transportMode: string,
  orgId: string,
  supabaseUrl: string,
  authorization: string
): Promise<{ elements: RouteMatrixElement[]; source: string }> {
  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/compute-route-matrix`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': authorization,
      },
      body: JSON.stringify({
        origins,
        destinations,
        transport_mode: transportMode,
        org_id: orgId,
      }),
    });

    if (!response.ok) {
      throw new Error(`Route matrix failed: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.warn('Route matrix API failed:', error);
    return { elements: [], source: 'failed' };
  }
}

// Get working dates in range
function getWorkingDates(startDate: string, endDate: string, excludeWeekends: boolean): Date[] {
  const dates: Date[] = [];
  const start = new Date(startDate);
  const end = new Date(endDate);
  
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const dayOfWeek = d.getDay();
    if (excludeWeekends && (dayOfWeek === 0 || dayOfWeek === 6)) continue;
    dates.push(new Date(d));
  }
  
  return dates;
}

// Get day name for working hours lookup
function getDayName(date: Date): string {
  const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return days[date.getDay()];
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // Authenticate the caller before using the service-role client.
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Authentication required' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: authError } = await supabaseAuth.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: profile, error: profileError } = await supabaseAuth
      .from('profiles').select('org_id').eq('id', user.id).single();
    if (profileError || !profile?.org_id) {
      return new Response(JSON.stringify({ error: 'User organisation not found' }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body: OptimizeRequest = await req.json();
    const {
      org_id, start_date, end_date, exclude_weekends, report_ids, clerk_ids,
      transport_mode = 'DRIVE', constraints,
    } = body;

    if (!org_id || org_id !== profile.org_id) {
      return new Response(JSON.stringify({ error: 'Forbidden: organisation mismatch' }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!Array.isArray(report_ids) || !report_ids.length ||
        !Array.isArray(clerk_ids) || !clerk_ids.length ||
        !constraints || !start_date || !end_date) {
      return new Response(JSON.stringify({ error: 'Invalid scheduling request' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Verify every requested report and clerk belongs to the caller's organisation.
    const uniqueReportIds = [...new Set(report_ids)];
    const uniqueClerkIds = [...new Set(clerk_ids)];
    const [{ data: ownedReports, error: ownedReportsError }, { data: ownedClerks, error: ownedClerksError }] =
      await Promise.all([
        supabase.from('reports').select('id').eq('org_id', org_id).in('id', uniqueReportIds),
        supabase.from('profiles').select('id').eq('org_id', org_id).in('id', uniqueClerkIds),
      ]);
    if (ownedReportsError || ownedClerksError) throw new Error('Unable to verify scheduling resources');
    if ((ownedReports ?? []).length !== uniqueReportIds.length ||
        (ownedClerks ?? []).length !== uniqueClerkIds.length) {
      return new Response(JSON.stringify({ error: 'One or more reports or clerks do not belong to this organisation' }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Fetch reports with their properties
    const { data: reportsData, error: reportError } = await supabase
      .from('reports')
      .select(`
        id, 
        type,
        property_id,
        property:properties(
          id,
          address_line1, 
          city, 
          latitude, 
          longitude, 
          estimated_service_minutes, 
          time_window_start, 
          time_window_end
        )
      `)
      .eq('org_id', org_id)
      .in('id', report_ids);

    if (reportError) throw reportError;

    // Filter reports with valid property coordinates
    const reportsWithCoords: ReportWithProperty[] = (reportsData || [])
      .filter(r => {
        const prop = Array.isArray(r.property) ? r.property[0] : r.property;
        return prop && prop.latitude && prop.longitude;
      })
      .map(r => ({
        id: r.id,
        type: r.type,
        property_id: r.property_id,
        property: {
          ...(Array.isArray(r.property) ? r.property[0] : r.property),
          latitude: Number((Array.isArray(r.property) ? r.property[0] : r.property).latitude),
          longitude: Number((Array.isArray(r.property) ? r.property[0] : r.property).longitude),
        }
      }));

    console.log(`Found ${reportsWithCoords.length} reports with valid coordinates`);

    // Build travel time cache using Google Routes API - keyed by mode as well
    const travelTimeCache = new Map<string, number>();
    let routeSource: 'google' | 'haversine' | 'mixed' | 'none' = 'none';
    let googleBatches = 0;
    let haversineBatches = 0;
    
    // Collect all unique transport modes from clerk settings
    const uniqueModes = new Set<string>([transport_mode]);
    for (const clerkId of clerk_ids) {
      const { data: settings } = await supabase
        .from('clerk_settings')
        .select('preferred_transport_mode')
        .eq('user_id', clerkId)
        .single();
      if (settings?.preferred_transport_mode) {
        uniqueModes.add(settings.preferred_transport_mode);
      }
    }
    
    console.log(`Transport modes to compute: ${Array.from(uniqueModes).join(', ')}`);
    
    if (reportsWithCoords.length > 1) {
      const locations = reportsWithCoords.map(r => ({ latitude: r.property.latitude, longitude: r.property.longitude }));
      
      // Compute route matrix for each unique transport mode
      for (const mode of uniqueModes) {
        const batchSize = 10;
        for (let i = 0; i < locations.length; i += batchSize) {
          const origins = locations.slice(i, Math.min(i + batchSize, locations.length));
          
          for (let j = 0; j < locations.length; j += batchSize) {
            const destinations = locations.slice(j, Math.min(j + batchSize, locations.length));
            
            const { elements, source } = await fetchRouteMatrix(
              origins,
              destinations,
              mode,
              org_id,
              supabaseUrl,
              authHeader
            );
            
            console.log(`Route matrix batch (${mode}): ${origins.length}x${destinations.length}, source: ${source}`);
            
            // Track which source was used
            if (source === 'google') googleBatches++;
            else if (source === 'haversine') haversineBatches++;
            
            for (const el of elements) {
              if (el.status === 'OK') {
                const origin = origins[el.originIndex];
                const dest = destinations[el.destinationIndex];
                // Include mode in the cache key
                const key = `${mode}:${coordKey(origin.latitude, origin.longitude, dest.latitude, dest.longitude)}`;
                travelTimeCache.set(key, el.duration_minutes);
              }
            }
          }
        }
      }
      
      // Determine overall route source
      if (googleBatches > 0 && haversineBatches === 0) routeSource = 'google';
      else if (haversineBatches > 0 && googleBatches === 0) routeSource = 'haversine';
      else if (googleBatches > 0 && haversineBatches > 0) routeSource = 'mixed';
    }
    
    // Helper to get travel time (uses mode-specific cache or falls back to Haversine)
    function getTravelMinutes(fromLat: number, fromLng: number, toLat: number, toLng: number, mode: string = transport_mode): number {
      const key = `${mode}:${coordKey(fromLat, fromLng, toLat, toLng)}`;
      const cached = travelTimeCache.get(key);
      if (cached !== undefined) return cached;
      return estimateTravelMinutesHaversine(fromLat, fromLng, toLat, toLng, mode);
    }

    // Fetch clerk settings with start location
    const { data: clerkSettingsData } = await supabase
      .from('clerk_settings')
      .select('*, start_location:clerk_locations!start_location_id(latitude, longitude)')
      .in('user_id', clerk_ids);

    const clerkSettingsMap = new Map<string, ClerkSettings & { start_location?: { latitude: number; longitude: number } }>();
    (clerkSettingsData || []).forEach(s => {
      clerkSettingsMap.set(s.user_id, s);
    });

    // Default clerk settings for those without custom settings
    const defaultSettings: Omit<ClerkSettings, 'user_id'> = {
      default_start_lat: null,
      default_start_lng: null,
      max_visits_per_day: constraints.max_visits_per_day,
      max_drive_minutes_per_day: constraints.max_drive_minutes_per_day,
      working_hours: {
        mon: { start: '09:00', end: '17:00' },
        tue: { start: '09:00', end: '17:00' },
        wed: { start: '09:00', end: '17:00' },
        thu: { start: '09:00', end: '17:00' },
        fri: { start: '09:00', end: '17:00' },
      },
      preferred_transport_mode: 'DRIVE',
      start_location_id: null,
    };

    // Get working dates
    const workingDates = getWorkingDates(start_date, end_date, exclude_weekends);
    console.log(`Working dates: ${workingDates.length}`);

    // Sort reports based on optimization goal
    let sortedReports = [...reportsWithCoords];
    if (constraints.optimization_goal === 'balance_workload') {
      // Shuffle for more even distribution
      sortedReports = sortedReports.sort(() => Math.random() - 0.5);
    }
    // Note: earliest_due would need due_date on reports - for now just use insertion order

    // Track scheduled and unassigned
    const scheduled: Array<{
      report_id: string;
      property_id: string;
      clerk_id: string;
      start_time: string;
      end_time: string;
      sequence_index: number;
      drive_minutes_from_previous: number;
      service_minutes: number;
    }> = [];
    
    const unassigned: Array<{ report_id: string; reason: string }> = [];
    const reportAssigned = new Set<string>();

    // For each date, assign reports to clerks
    for (const date of workingDates) {
      const dayName = getDayName(date);
      
      // Track clerk state for this day
      const clerkState = new Map<string, {
        currentLat: number;
        currentLng: number;
        totalDriveMinutes: number;
        totalServiceMinutes: number;
        visitCount: number;
        currentTime: Date;
        workEnd: Date;
        transportMode: string;
      }>();

      // Initialize clerk state
      for (const clerkId of clerk_ids) {
        const settings = clerkSettingsMap.get(clerkId) || { ...defaultSettings, user_id: clerkId };
        const workingHours = settings.working_hours?.[dayName];
        
        if (!workingHours) continue; // Clerk doesn't work this day

        const [startHour, startMin] = workingHours.start.split(':').map(Number);
        const [endHour, endMin] = workingHours.end.split(':').map(Number);

        const workStart = new Date(date);
        workStart.setHours(startHour, startMin, 0, 0);

        const workEnd = new Date(date);
        workEnd.setHours(endHour, endMin, 0, 0);

        // Use clerk's saved start location, then default location, then center of properties
        let startLat: number | null = null;
        let startLng: number | null = null;

        // First priority: saved start location from clerk_locations
        if (settings.start_location) {
          startLat = Number(settings.start_location.latitude);
          startLng = Number(settings.start_location.longitude);
        }
        
        // Second priority: legacy default_start fields
        if (!startLat || !startLng) {
          startLat = settings.default_start_lat;
          startLng = settings.default_start_lng;
        }

        // Fallback: center of all report properties
        if (!startLat || !startLng) {
          const avgLat = reportsWithCoords.reduce((sum: number, r) => sum + r.property.latitude, 0) / reportsWithCoords.length;
          const avgLng = reportsWithCoords.reduce((sum: number, r) => sum + r.property.longitude, 0) / reportsWithCoords.length;
          startLat = avgLat;
          startLng = avgLng;
        }

        // Use clerk's preferred transport mode
        const clerkTransport = settings.preferred_transport_mode || transport_mode;

        clerkState.set(clerkId, {
          currentLat: startLat,
          currentLng: startLng,
          totalDriveMinutes: 0,
          totalServiceMinutes: 0,
          visitCount: 0,
          currentTime: workStart,
          workEnd,
          transportMode: clerkTransport,
        });
      }

      // Assignment with workload balancing: for each unassigned report, find best clerk
      for (const report of sortedReports) {
        if (reportAssigned.has(report.id)) continue;

        const property = report.property;
        let bestClerk: string | null = null;
        let bestScore = Infinity;
        let bestStartTime: Date | null = null;
        let bestTravelTime = 0;

        // Calculate min/max visit counts for normalization
        let minVisits = Infinity;
        let maxVisits = 0;
        for (const clerkId of clerk_ids) {
          const state = clerkState.get(clerkId);
          if (state) {
            minVisits = Math.min(minVisits, state.visitCount);
            maxVisits = Math.max(maxVisits, state.visitCount);
          }
        }

        for (const clerkId of clerk_ids) {
          const state = clerkState.get(clerkId);
          if (!state) continue;

          const settings = clerkSettingsMap.get(clerkId) || { ...defaultSettings, user_id: clerkId };
          const clerkMaxVisits = settings.max_visits_per_day || constraints.max_visits_per_day;
          const maxDrive = settings.max_drive_minutes_per_day || constraints.max_drive_minutes_per_day;

          // Check constraints
          if (state.visitCount >= clerkMaxVisits) continue;

          // Use clerk's preferred transport mode for travel time calculation
          const travelMinutes = getTravelMinutes(
            state.currentLat, state.currentLng,
            property.latitude, property.longitude,
            state.transportMode
          );

          if (state.totalDriveMinutes + travelMinutes > maxDrive) continue;

          const serviceMinutes = property.estimated_service_minutes || constraints.default_service_minutes;
          const arrivalTime = new Date(state.currentTime.getTime() + travelMinutes * 60000);
          const endTime = new Date(arrivalTime.getTime() + serviceMinutes * 60000);

          // Check if within working hours
          if (endTime > state.workEnd) continue;

          // Check time window constraints
          if (constraints.respect_time_windows && property.time_window_start && property.time_window_end) {
            const windowStart = new Date(date);
            const [wsH, wsM] = property.time_window_start.split(':').map(Number);
            windowStart.setHours(wsH, wsM, 0, 0);

            const windowEnd = new Date(date);
            const [weH, weM] = property.time_window_end.split(':').map(Number);
            windowEnd.setHours(weH, weM, 0, 0);

            if (arrivalTime < windowStart || arrivalTime > windowEnd) continue;
          }

          // Calculate score based on optimization goal
          let score: number;
          if (constraints.optimization_goal === 'balance_workload') {
            // Heavily favor clerks with fewer visits, add small travel penalty
            const visitPenalty = state.visitCount * 100; // Major factor
            score = visitPenalty + travelMinutes;
          } else {
            // minimize_travel: still balance but prioritize travel time
            // Add a smaller penalty for clerks with more visits to encourage distribution
            const visitDiff = maxVisits > minVisits ? (state.visitCount - minVisits) / (maxVisits - minVisits + 1) : 0;
            const balancePenalty = visitDiff * 20; // Add 20 min penalty for heavily loaded clerks
            score = travelMinutes + balancePenalty;
          }

          if (score < bestScore) {
            bestScore = score;
            bestClerk = clerkId;
            bestStartTime = arrivalTime;
            bestTravelTime = travelMinutes;
          }
        }

        if (bestClerk && bestStartTime) {
          const state = clerkState.get(bestClerk)!;
          const serviceMinutes = property.estimated_service_minutes || constraints.default_service_minutes;
          const endTime = new Date(bestStartTime.getTime() + serviceMinutes * 60000);

          scheduled.push({
            report_id: report.id,
            property_id: report.property_id,
            clerk_id: bestClerk,
            start_time: bestStartTime.toISOString(),
            end_time: endTime.toISOString(),
            sequence_index: state.visitCount,
            drive_minutes_from_previous: bestTravelTime,
            service_minutes: serviceMinutes,
          });

          // Update clerk state
          state.currentLat = property.latitude;
          state.currentLng = property.longitude;
          state.totalDriveMinutes += bestTravelTime;
          state.totalServiceMinutes += serviceMinutes;
          state.visitCount += 1;
          state.currentTime = endTime;

          reportAssigned.add(report.id);
        }
      }
    }

    // Mark unassigned reports
    for (const report of reportsWithCoords) {
      if (!reportAssigned.has(report.id)) {
        unassigned.push({
          report_id: report.id,
          reason: 'No available time slot',
        });
      }
    }

    // Also mark reports that were in request but had no coordinates
    const reportsWithCoordsSet = new Set(reportsWithCoords.map(r => r.id));
    for (const reportId of report_ids) {
      if (!reportsWithCoordsSet.has(reportId) && !reportAssigned.has(reportId)) {
        unassigned.push({
          report_id: reportId,
          reason: 'Missing coordinates',
        });
      }
    }

    // Create draft schedule events in database
    if (scheduled.length > 0) {
      // First, create route_days entries
      const routeDayMap = new Map<string, string>(); // clerk_id + date -> route_day_id
      const routeDaysToInsert = new Map<string, any>();

      for (const event of scheduled) {
        const eventDate = new Date(event.start_time).toISOString().split('T')[0];
        const key = `${event.clerk_id}_${eventDate}`;
        
        if (!routeDaysToInsert.has(key)) {
          routeDaysToInsert.set(key, {
            org_id,
            clerk_id: event.clerk_id,
            route_date: eventDate,
            status: 'draft',
            total_drive_minutes: 0,
            total_service_minutes: 0,
            total_stops: 0,
          });
        }
        
        const rd = routeDaysToInsert.get(key)!;
        rd.total_drive_minutes += event.drive_minutes_from_previous;
        rd.total_service_minutes += event.service_minutes;
        rd.total_stops += 1;
      }

      // Insert route days
      const { data: insertedRouteDays, error: rdError } = await supabase
        .from('route_days')
        .upsert(Array.from(routeDaysToInsert.values()), { 
          onConflict: 'clerk_id,route_date',
          ignoreDuplicates: false 
        })
        .select('id, clerk_id, route_date');

      if (rdError) {
        console.error('Route days error:', rdError);
      } else if (insertedRouteDays) {
        for (const rd of insertedRouteDays) {
          routeDayMap.set(`${rd.clerk_id}_${rd.route_date}`, rd.id);
        }
      }

      // Insert schedule events
      const eventsToInsert = scheduled.map(event => {
        const eventDate = new Date(event.start_time).toISOString().split('T')[0];
        const routeDayId = routeDayMap.get(`${event.clerk_id}_${eventDate}`);
        
        return {
          org_id,
          property_id: event.property_id,
          report_id: event.report_id,
          clerk_id: event.clerk_id,
          route_day_id: routeDayId || null,
          start_time: event.start_time,
          end_time: event.end_time,
          status: 'draft',
          sequence_index: event.sequence_index,
          drive_minutes_from_previous: event.drive_minutes_from_previous,
          service_minutes: event.service_minutes,
        };
      });

      const { error: eventsError } = await supabase
        .from('schedule_events')
        .insert(eventsToInsert);

      if (eventsError) {
        console.error('Events insert error:', eventsError);
        throw eventsError;
      }
    }

    const summary = {
      total_scheduled: scheduled.length,
      total_unassigned: unassigned.length,
      total_drive_minutes: scheduled.reduce((sum, e) => sum + e.drive_minutes_from_previous, 0),
      total_service_minutes: scheduled.reduce((sum, e) => sum + e.service_minutes, 0),
      route_source: routeSource,
    };

    console.log('Optimization complete:', summary);

    return new Response(JSON.stringify({
      scheduled,
      unassigned,
      summary,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });

  } catch (error: unknown) {
    console.error('Optimize error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Optimization failed';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
    );
  }
});
