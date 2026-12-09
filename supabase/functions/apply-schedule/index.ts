import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface ApplyRequest {
  org_id: string;
  action: 'apply_all' | 'apply_selected';
  route_day_ids?: string[];
  event_ids?: string[];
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

    const body: ApplyRequest = await req.json();

    const { org_id, action, route_day_ids, event_ids } = body;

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

    if (action === 'apply_all') {
      // Update all draft events to confirmed
      const { data: events, error: eventsError } = await supabase
        .from('schedule_events')
        .update({ status: 'confirmed' })
        .eq('org_id', org_id)
        .eq('status', 'draft')
        .select('id, report_id, clerk_id, start_time, end_time');

      if (eventsError) throw eventsError;

      // Update all draft route_days to confirmed
      const { error: routeError } = await supabase
        .from('route_days')
        .update({ status: 'confirmed' })
        .eq('org_id', org_id)
        .eq('status', 'draft');

      if (routeError) throw routeError;

      // Update existing reports with scheduled_at and assigned_user_id
      if (events && events.length > 0) {
        for (const event of events) {
          if (event.report_id) {
            const { error: reportError } = await supabase
              .from('reports')
              .update({
                scheduled_at: event.start_time,
                assigned_user_id: event.clerk_id,
                workflow_state: 'assigned',
              })
              .eq('id', event.report_id)
              .eq('org_id', org_id);

            if (reportError) {
              console.error(`Report update error for ${event.report_id}:`, reportError);
            }
          }
        }
      }

      console.log(`Applied ${events?.length || 0} events`);

      return new Response(JSON.stringify({
        success: true,
        applied_count: events?.length || 0,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      });
    } else if (action === 'apply_selected') {
      let appliedCount = 0;

      if (event_ids && event_ids.length > 0) {
        const { data: events, error } = await supabase
          .from('schedule_events')
          .update({ status: 'confirmed' })
          .in('id', event_ids)
          .eq('org_id', org_id)
          .eq('status', 'draft')
          .select();

        if (error) throw error;
        appliedCount = events?.length || 0;
      }

      if (route_day_ids && route_day_ids.length > 0) {
        // Update events for selected route days
        const { data: events, error: eventsError } = await supabase
          .from('schedule_events')
          .update({ status: 'confirmed' })
          .in('route_day_id', route_day_ids)
          .eq('org_id', org_id)
          .eq('status', 'draft')
          .select();

        if (eventsError) throw eventsError;
        appliedCount += events?.length || 0;

        // Update the route days
        const { error: routeError } = await supabase
          .from('route_days')
          .update({ status: 'confirmed' })
          .in('id', route_day_ids)
          .eq('org_id', org_id)
          .eq('status', 'draft');

        if (routeError) throw routeError;
      }

      return new Response(JSON.stringify({
        success: true,
        applied_count: appliedCount,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      });
    }

    throw new Error('Invalid action');

  } catch (error: unknown) {
    console.error('Apply schedule error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to apply schedule';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
    );
  }
});
