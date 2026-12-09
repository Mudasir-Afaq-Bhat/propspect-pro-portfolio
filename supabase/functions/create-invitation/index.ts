import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Input validation schema
const invitationRequestSchema = z.object({
  email: z.string()
    .email('Invalid email format')
    .max(255, 'Email too long')
    .toLowerCase()
    .trim(),
  role: z.enum(['owner', 'manager', 'agent', 'inspector', 'clerk', 'tenant', 'client'], {
    errorMap: () => ({ message: 'Invalid role' })
  })
});

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Authentication required' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const token = authHeader.replace('Bearer ', '');
    
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: authError } = await supabaseClient.auth.getUser(token);
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Authentication failed' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { data: userRole } = await supabaseClient
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .single();

    if (!userRole || (userRole.role !== 'owner' && userRole.role !== 'manager')) {
      return new Response(
        JSON.stringify({ error: 'Insufficient permissions' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { data: profile } = await supabaseClient
      .from('profiles')
      .select('org_id')
      .eq('id', user.id)
      .single();

    if (!profile || !profile.org_id) {
      return new Response(
        JSON.stringify({ error: 'Profile not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Parse and validate request body
    const rawBody = await req.json();
    
    let validatedInput;
    try {
      validatedInput = invitationRequestSchema.parse(rawBody);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return new Response(
          JSON.stringify({ 
            error: 'Invalid input',
            details: error.errors.map(e => e.message)
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      throw error;
    }

    const { email, role } = validatedInput;

    // Always create invitation record first
    const { data: invitation, error: invitationError } = await supabaseClient
      .from('invitations')
      .insert({
        email,
        role,
        org_id: profile.org_id,
        created_by: user.id,
      })
      .select()
      .single();

    if (invitationError) {
      console.error('Invitation creation failed:', {
        error: invitationError,
        timestamp: new Date().toISOString()
      });
      return new Response(
        JSON.stringify({ error: 'Failed to create invitation' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const inviteUrl = `${req.headers.get('origin')}/auth?invite=${invitation.token}`;

    // Check if user with this email already exists
    const { data: existingProfile } = await supabaseClient
      .from('profiles')
      .select('id, email')
      .eq('email', email)
      .maybeSingle();

    if (existingProfile) {
      // User exists - also create notification for immediate visibility
      const { error: notificationError } = await supabaseClient
        .from('notifications')
        .insert({
          user_id: existingProfile.id,
          type: 'org_invitation',
          title: 'Organization Invitation',
          message: `You have been invited to join an organization as ${role}`,
          action_url: inviteUrl,
          metadata: {
            org_id: profile.org_id,
            role: role,
            invited_by: user.id,
            invitation_id: invitation.id,
          },
        });

      if (notificationError) {
        console.error('Notification creation failed:', {
          error: notificationError,
          timestamp: new Date().toISOString()
        });
      }

      return new Response(
        JSON.stringify({ 
          message: 'Invitation created and notification sent to existing user',
          existingUser: true,
          invitationId: invitation.id,
          inviteUrl,
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // User doesn't exist - just return invitation
    return new Response(
      JSON.stringify({ 
        invitation,
        inviteUrl,
        existingUser: false,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );

  } catch (error: unknown) {
    // Log detailed error server-side only
    console.error('Invitation error:', {
      message: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      timestamp: new Date().toISOString()
    });
    
    // Return generic error to client
    return new Response(
      JSON.stringify({ error: 'Request failed' }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});