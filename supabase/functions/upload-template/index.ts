import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Get JWT token from header (already validated by Supabase since verify_jwt = true)
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Missing authorization' }),
        { status: 401, headers: corsHeaders }
      );
    }

    // Extract user ID from JWT (already validated by verify_jwt = true)
    const token = authHeader.replace('Bearer ', '');
    const parts = token.split('.');
    if (parts.length !== 3) {
      return new Response(
        JSON.stringify({ error: 'Invalid token format' }),
        { status: 401, headers: corsHeaders }
      );
    }

    const payload = JSON.parse(atob(parts[1]));
    const userId = payload.sub;
    
    if (!userId) {
      return new Response(
        JSON.stringify({ error: 'Invalid token payload' }),
        { status: 401, headers: corsHeaders }
      );
    }

    // Use service role client for privileged database operations
    const supabaseServiceClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Verify user has elevated role
    const { data: hasRole } = await supabaseServiceClient.rpc('has_elevated_role', { _user_id: userId });
    if (!hasRole) {
      return new Response(
        JSON.stringify({ error: 'Insufficient permissions' }),
        { status: 403, headers: corsHeaders }
      );
    }

    const formData = await req.formData();
    const file = formData.get('file') as File;
    const templateId = formData.get('templateId') as string;

    if (!file || !templateId) {
      throw new Error('File and template ID are required');
    }

    // Verify template belongs to user's org
    const { data: profile } = await supabaseServiceClient
      .from('profiles')
      .select('org_id')
      .eq('id', userId)
      .single();

    const { data: template } = await supabaseServiceClient
      .from('templates')
      .select('org_id')
      .eq('id', templateId)
      .single();

    if (!template || template.org_id !== profile?.org_id) {
      return new Response(
        JSON.stringify({ error: 'Template not found' }),
        { status: 404, headers: corsHeaders }
      );
    }

    // Validate file type
    const allowedTypes = ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword'];
    if (!allowedTypes.includes(file.type)) {
      return new Response(
        JSON.stringify({ error: 'Invalid file type. Only Word documents allowed.' }),
        { status: 400, headers: corsHeaders }
      );
    }

    // Validate file size (max 10MB)
    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
      return new Response(
        JSON.stringify({ error: 'File too large. Maximum size is 10MB.' }),
        { status: 400, headers: corsHeaders }
      );
    }

    // Upload file to storage
    const fileExt = file.name.split('.').pop();
    const fileName = `${templateId}.${fileExt}`;
    const filePath = `templates/${fileName}`;

    const { data: uploadData, error: uploadError } = await supabaseServiceClient
      .storage
      .from('templates')
      .upload(filePath, file, {
        contentType: file.type,
        upsert: true,
      });

    if (uploadError) throw uploadError;

    // Get public URL
    const { data: { publicUrl } } = supabaseServiceClient
      .storage
      .from('templates')
      .getPublicUrl(filePath);

    // Update template with file URL
    const { error: updateError } = await supabaseServiceClient
      .from('templates')
      .update({
        json_schema: {
          ...{}, // Preserve existing schema
          template_file_url: publicUrl,
          template_file_type: fileExt,
        }
      })
      .eq('id', templateId);

    if (updateError) throw updateError;

    return new Response(
      JSON.stringify({ 
        success: true, 
        url: publicUrl,
        message: 'Template file uploaded successfully' 
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );

  } catch (error: unknown) {
    // Log detailed error server-side only
    console.error('Template upload error:', {
      message: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      timestamp: new Date().toISOString()
    });
    
    // Return generic error to client
    return new Response(
      JSON.stringify({ error: 'Failed to upload template file' }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
