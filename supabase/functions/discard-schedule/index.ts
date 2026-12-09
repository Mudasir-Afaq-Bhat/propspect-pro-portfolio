import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface DiscardRequest {
  org_id: string;
  route_day_ids?: string[];
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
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

    const body: DiscardRequest = await req.json();

    const { org_id, route_day_ids } = body;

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

    // 4. Use service role client for operations (after authorization check)
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    if (route_day_ids !== undefined && (!Array.isArray(route_day_ids) || route_day_ids.some(id => typeof id !== 'string'))) {
      return new Response(JSON.stringify({ error: 'Invalid route day selection' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (route_day_ids && route_day_ids.length > 0) {
      const { data: ownedRouteDays, error: routeLookupError } = await supabase
        .from('route_days').select('id').eq('org_id', org_id)
        .eq('status', 'draft').in('id', route_day_ids);
      if (routeLookupError) throw routeLookupError;
      const ownedRouteDayIds = (ownedRouteDays ?? []).map(day => day.id);
      if (ownedRouteDayIds.length !== route_day_ids.length) {
        return new Response(JSON.stringify({ error: 'One or more route days do not belong to this organisation' }), {
          status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      // Get report IDs from this organisation's selected draft events before deleting
      const { data: events } = await supabase
        .from('schedule_events')
        .select('report_id')
        .in('route_day_id', ownedRouteDayIds)
        .eq('org_id', org_id)
        .eq('status', 'draft');

      const reportIds = (events || [])
        .map(e => e.report_id)
        .filter((id): id is string => id !== null);

      // Delete specific route days and their events
      const { error: eventsError } = await supabase
        .from('schedule_events')
        .delete()
        .in('route_day_id', ownedRouteDayIds)
        .eq('org_id', org_id)
        .eq('status', 'draft');

      if (eventsError) throw eventsError;

      const { error: routeError } = await supabase
        .from('route_days')
        .delete()
        .in('id', ownedRouteDayIds)
        .eq('org_id', org_id)
        .eq('status', 'draft');

      if (routeError) throw routeError;

      // Reset reports that were in the discarded schedule
      if (reportIds.length > 0) {
        const { error: reportsError } = await supabase
          .from('reports')
          .update({
            scheduled_at: null,
            assigned_user_id: null,
            workflow_state: 'pending',
          })
          .eq('org_id', org_id)
          .in('id', reportIds);

        if (reportsError) {
          console.error('Error resetting reports:', reportsError);
        }
      }

    } else {
      // Get report IDs from all draft events before deleting
      const { data: events } = await supabase
        .from('schedule_events')
        .select('report_id')
        .eq('org_id', org_id)
        .eq('status', 'draft');

      const reportIds = (events || [])
        .map(e => e.report_id)
        .filter((id): id is string => id !== null);

      // Delete all drafts for the org
      const { error: eventsError } = await supabase
        .from('schedule_events')
        .delete()
        .eq('org_id', org_id)
        .eq('status', 'draft');

      if (eventsError) throw eventsError;

      const { error: routeError } = await supabase
        .from('route_days')
        .delete()
        .eq('org_id', org_id)
        .eq('status', 'draft');

      if (routeError) throw routeError;

      // Reset reports that were in the discarded schedule
      if (reportIds.length > 0) {
        const { error: reportsError } = await supabase
          .from('reports')
          .update({
            scheduled_at: null,
            assigned_user_id: null,
            workflow_state: 'pending',
          })
          .in('id', reportIds);

        if (reportsError) {
          console.error('Error resetting reports:', reportsError);
        }
      }
    }

    console.log('Draft schedule discarded');

    return new Response(JSON.stringify({
      success: true,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });

  } catch (error: unknown) {
    console.error('Discard schedule error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to discard schedule';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
    );
  }
});
