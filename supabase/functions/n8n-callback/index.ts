import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-n8n-signature',
};

// Input validation schema
const itemSchema = z.object({
  item_name: z.string().trim().min(1).max(200),
  item_number: z.coerce.number().optional(),
  description: z.string().max(5000).optional(),
  condition: z.string().max(2000).optional()
});

const roomSchema = z.object({
  room_name: z.string().trim().min(1).max(100),
  items: z.array(itemSchema).max(500)
});

const requestSchema = z.object({
  job_id: z.string().uuid(),
  rooms: z.array(roomSchema).max(50).optional()
});

async function verifyWebhookSignature(
  signature: string | null,
  requestBody: string,
  secret: string
): Promise<boolean> {
  if (!signature || !secret) return false;
  
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  
  const signatureBuffer = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(requestBody)
  );
  
  const expectedSignature = Array.from(new Uint8Array(signatureBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
  
  return signature === expectedSignature;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Get request body as text for signature verification
    const requestBody = await req.text();
    let signature = req.headers.get('x-n8n-signature');
    
    // Parse and validate request data
    let requestData;
    try {
      const parsed = JSON.parse(requestBody);
      // Handle both array and object responses from n8n
      const rawData = Array.isArray(parsed) && parsed.length > 0 ? parsed[0] : parsed;
      
      // Fallback: check for signature in body if not in header
      if (!signature && rawData._signature) {
        signature = rawData._signature;
      }
      
      // Remove _signature from data before validation
      const { _signature, ...cleanData } = rawData;
      
      // Compute signature over the body WITHOUT _signature field for verification
      // The body sent for signing is the clean data
      requestData = requestSchema.parse(cleanData);
    } catch (error) {
      if (error instanceof z.ZodError) {
        console.error('Validation error:', error.errors);
        return new Response(
          JSON.stringify({ 
            error: 'Invalid input',
            details: error.errors.map(e => `${e.path.join('.')}: ${e.message}`)
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      throw error;
    }
    
    const { job_id, rooms } = requestData;

    // Get job details to retrieve org_id
    const { data: job, error: jobError } = await supabaseClient
      .from('ai_processing_jobs')
      .select('report_id, org_id, scope_rooms')
      .eq('id', job_id)
      .single();

    if (jobError || !job) {
      console.error('Job not found:', jobError);
      return new Response(
        JSON.stringify({ error: 'Job not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Determine which webhook secret to use based on report type
    const { data: reportForType } = await supabaseClient
      .from('reports')
      .select('type')
      .eq('id', job.report_id)
      .single();

    const isTechnical = reportForType?.type === 'technical_machinery';

    // Verify webhook signature
    const { data: org } = await supabaseClient
      .from('organizations')
      .select('n8n_webhook_secret, n8n_technical_webhook_secret')
      .eq('id', job.org_id)
      .single();

    const webhookSecret = isTechnical ? org?.n8n_technical_webhook_secret : org?.n8n_webhook_secret;

    if (!webhookSecret) {
      console.error('Webhook secret not configured for organization (type:', isTechnical ? 'technical' : 'standard', ')');
      return new Response(
        JSON.stringify({ error: 'Webhook not configured' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Multi-strategy signature verification to handle JSON serialization differences
    const secret = webhookSecret;

    // Strategy 1: Remove _signature from raw body using regex (preserves exact key order)
    const bodyWithoutSig = requestBody
      .replace(/,\s*"_signature"\s*:\s*"[a-f0-9]+"\s*/g, '')
      .replace(/"_signature"\s*:\s*"[a-f0-9]+"\s*,?\s*/g, '');

    // Strategy 2: Parse, strip, re-stringify (fallback for different formatting)
    const parsed2 = JSON.parse(requestBody);
    const rawForSigning = Array.isArray(parsed2) && parsed2.length > 0 ? parsed2[0] : parsed2;
    const { _signature: _s, ...dataOnly } = rawForSigning;
    const reStringified = JSON.stringify(dataOnly);

    // Try each strategy in order
    const candidates = [bodyWithoutSig, reStringified, requestBody];
    let verified = false;
    for (let i = 0; i < candidates.length; i++) {
      console.log(`Trying signature strategy ${i + 1}, body length: ${candidates[i].length}`);
      if (await verifyWebhookSignature(signature, candidates[i], secret)) {
        console.log(`Signature verified with strategy ${i + 1}`);
        verified = true;
        break;
      }
    }

    if (!verified) {
      console.error('Invalid webhook signature. None of the verification strategies matched.');
      return new Response(
        JSON.stringify({ error: 'Invalid signature' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Received authenticated callback for job ${job_id} with ${rooms?.length || 0} rooms`);

    // Get property_id from report
    const { data: reportData, error: reportError } = await supabaseClient
      .from('reports')
      .select('property_id')
      .eq('id', job.report_id)
      .single();

    if (reportError || !reportData) {
      console.error('Report not found:', reportError);
      return new Response(
        JSON.stringify({ error: 'Report not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Process items and save to database
    const itemsToInsert = [];
    // Sections whose old items are replaced — cleared only right before the
    // new items are written, so a failure never leaves a room empty.
    const sectionIdsToClear = new Set<string>();
    
    for (const room of rooms || []) {
      const { room_name, items } = room;
      
      // Find or create room using property_id (not report_id)
      let { data: existingRoom } = await supabaseClient
        .from('rooms')
        .select('id')
        .eq('name', room_name)
        .eq('property_id', reportData.property_id)
        .single();

      let roomId = existingRoom?.id;
      
      if (!roomId) {
        const { data: newRoom, error: roomError } = await supabaseClient
          .from('rooms')
          .insert({ name: room_name, property_id: reportData.property_id })
          .select('id')
          .single();
          
        if (roomError) {
          console.error('Failed to create room:', roomError);
          continue;
        }
        roomId = newRoom.id;
      }

      // Get or create report section for this room
      const sectionKey = `room_${roomId}`;
      let { data: section } = await supabaseClient
        .from('report_sections')
        .select('id')
        .eq('report_id', job.report_id)
        .eq('key', sectionKey)
        .single();

      if (!section) {
        const { data: newSection, error: sectionError } = await supabaseClient
          .from('report_sections')
          .insert({
            report_id: job.report_id,
            key: sectionKey,
            title: room_name
          })
          .select('id')
          .single();
          
        if (sectionError) {
          console.error('Failed to create section:', sectionError);
          continue;
        }
        section = newSection;
      } else {
        // Room is being regenerated: its previous items are replaced just
        // before the new ones are inserted, so a re-run never duplicates
        // content and a failed insert never empties the room.
        sectionIdsToClear.add(section.id);
      }

      // Add items to insert list
      for (const item of items || []) {
        let description = item.description || '';
        let conditionText = item.condition || '';
        
        // Parse description to extract condition if it contains "Condition:" separator
        if (description.includes('Condition:')) {
          const parts = description.split('Condition:');
          if (parts.length >= 2) {
            description = parts[0].trim();
            conditionText = parts.slice(1).join('Condition:').trim();
          }
        }
        
        // Map condition text to enum value
        let conditionEnum = null;
        if (conditionText) {
          const lowerCondition = conditionText.toLowerCase();
          if (lowerCondition.includes('new') || lowerCondition.includes('brand new')) {
            conditionEnum = 'new';
          } else if (lowerCondition.includes('good') || lowerCondition.includes('excellent')) {
            conditionEnum = 'good';
          } else if (lowerCondition.includes('fair') || lowerCondition.includes('average')) {
            conditionEnum = 'fair';
          } else if (lowerCondition.includes('poor') || lowerCondition.includes('damaged')) {
            conditionEnum = 'poor';
          }
        }
        
        const findings = {
          description: description,
          condition_text: conditionText,
          item_number: item.item_number
        };
        
        itemsToInsert.push({
          section_id: section.id,
          room_id: roomId,
          name: item.item_name,
          notes: description,
          condition: conditionEnum,
          findings_json: findings
        });
      }
    }

    // Limit total items per request
    if (itemsToInsert.length > 500) {
      return new Response(
        JSON.stringify({ error: 'Too many items. Maximum 500 items per request.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Swap in the new content: clear the replaced rooms, then insert.
    if (itemsToInsert.length > 0) {
      if (sectionIdsToClear.size > 0) {
        const { error: clearError } = await supabaseClient
          .from('report_items')
          .delete()
          .in('section_id', Array.from(sectionIdsToClear));
        if (clearError) {
          console.error('Failed to clear existing items for sections:', clearError);
          throw clearError;
        }
      }

      const { error: insertError } = await supabaseClient
        .from('report_items')
        .insert(itemsToInsert);

      if (insertError) {
        console.error('Failed to insert items:', insertError);
        throw insertError;
      }
    }

    // Update job status to completed
    const { error: updateError } = await supabaseClient
      .from('ai_processing_jobs')
      .update({ 
        status: 'completed',
        result_json: { rooms }
      })
      .eq('id', job_id);

    if (updateError) {
      console.error('Failed to update job status:', updateError);
    }

    // Create notification for the user
    const { data: report } = await supabaseClient
      .from('reports')
      .select('assigned_user_id, property_id, properties(address_line1, city)')
      .eq('id', job.report_id)
      .single();

    if (report?.assigned_user_id) {
      let propertyAddress = 'your property';
      if (report.properties) {
        if (Array.isArray(report.properties) && report.properties.length > 0) {
          propertyAddress = report.properties[0].address_line1 || propertyAddress;
        } else if (typeof report.properties === 'object' && 'address_line1' in report.properties) {
          propertyAddress = (report.properties as any).address_line1 || propertyAddress;
        }
      }
        
      await supabaseClient
        .from('notifications')
        .insert({
          user_id: report.assigned_user_id,
          type: 'ai_processing_complete',
          title: 'AI Processing Complete',
          message: (job as any).scope_rooms?.length
            ? `${itemsToInsert.length} items updated for ${(job as any).scope_rooms.join(', ')} in your report for ${propertyAddress}.`
            : `${itemsToInsert.length} items have been identified and added to your report for ${propertyAddress}.`,
          action_url: `/report/${job.report_id}`,
          metadata: { 
            job_id, 
            items_count: itemsToInsert.length,
            rooms_count: rooms?.length || 0
          }
        });
    }

    console.log(`Successfully processed ${itemsToInsert.length} items for job ${job_id}`);

    return new Response(
      JSON.stringify({ success: true, items_processed: itemsToInsert.length }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in n8n-callback:', error);
    
    return new Response(
      JSON.stringify({ error: 'Request failed' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
