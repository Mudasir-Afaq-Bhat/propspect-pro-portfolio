import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Input validation schemas
const itemSchema = z.object({
  item_number: z.string().optional(),
  item_name: z.string()
    .trim()
    .min(1, "Item name required")
    .max(200, "Item name too long"),
  description: z.string()
    .max(5000, "Description too long")
    .optional()
    .transform(val => val?.trim()),
  condition: z.string()
    .max(2000, "Condition text too long")
    .optional()
    .transform(val => val?.trim()),
  // Support legacy format
  name: z.string().optional(),
  notes: z.string().optional()
});

const roomSchema = z.object({
  name: z.string()
    .trim()
    .min(1, "Room name required")
    .max(100, "Room name too long")
    .regex(/^[a-zA-Z0-9\s\-_]+$/, "Invalid room name"),
  items: z.array(itemSchema)
    .min(1, "At least one item required")
    .max(100, "Too many items per room")
});

const requestSchema = z.object({
  reportId: z.string().uuid("Invalid report ID"),
  rooms: z.array(roomSchema)
    .min(1, "At least one room required")
    .max(50, "Too many rooms")
});

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } } }
    );

    // Verify user is authenticated
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      console.error('Auth error:', userError);
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Get user's org_id
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('org_id')
      .eq('id', user.id)
      .single();

    if (profileError || !profile) {
      console.error('Profile error:', profileError);
      return new Response(JSON.stringify({ error: 'User profile not found' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Parse and validate request body
    let rawBody;
    try {
      rawBody = await req.json();
      console.log('Received body:', JSON.stringify(rawBody).substring(0, 500));
    } catch (error) {
      console.error('JSON parse error:', error);
      return new Response(JSON.stringify({ 
        error: 'Invalid JSON in request body',
        details: error instanceof Error ? error.message : 'Unknown error'
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    
    let reportId, rooms;
    try {
      const validated = requestSchema.parse(rawBody);
      reportId = validated.reportId;
      rooms = validated.rooms;
      console.log(`Processing ${rooms.length} rooms for report ${reportId}`);
    } catch (error) {
      if (error instanceof z.ZodError) {
        console.error('Validation errors:', error.errors);
        return new Response(JSON.stringify({ 
          error: 'Invalid input data',
          details: error.errors.map(e => `${e.path.join('.')}: ${e.message}`),
          received: rawBody
        }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      throw error;
    }

    // Additional safety check for total items
    const totalItems = rooms.reduce((sum, r) => sum + r.items.length, 0);
    if (totalItems > 500) {
      return new Response(JSON.stringify({ 
        error: 'Too many items in single request. Maximum 500 items allowed.' 
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Verify report belongs to user's org
    const { data: report, error: reportError } = await supabase
      .from('reports')
      .select('org_id, property_id')
      .eq('id', reportId)
      .single();

    if (reportError || !report || report.org_id !== profile.org_id) {
      console.error('Report verification error:', reportError);
      return new Response(JSON.stringify({ error: 'Report not found or access denied' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const processedRooms = [];
    
    // Process each room and its items
    for (const roomData of rooms) {
      const { name: roomName, items } = roomData;

      if (!roomName || !items || !Array.isArray(items)) {
        console.warn('Skipping invalid room data:', roomData);
        continue;
      }

      // Find or create room in the property
      let room = await supabase
        .from('rooms')
        .select('id')
        .eq('property_id', report.property_id)
        .eq('name', roomName)
        .maybeSingle();

      let roomId;
      if (!room.data) {
        // Create new room
        const { data: newRoom, error: roomError } = await supabase
          .from('rooms')
          .insert({
            property_id: report.property_id,
            name: roomName,
          })
          .select('id')
          .single();

        if (roomError) {
          console.error('Room creation error:', roomError);
          continue;
        }
        roomId = newRoom.id;
      } else {
        roomId = room.data.id;
      }

      // Find or create report section for this room
      let section = await supabase
        .from('report_sections')
        .select('id')
        .eq('report_id', reportId)
        .eq('key', roomName.toLowerCase().replace(/\s+/g, '_'))
        .maybeSingle();

      let sectionId;
      if (!section.data) {
        const { data: newSection, error: sectionError } = await supabase
          .from('report_sections')
          .insert({
            report_id: reportId,
            title: roomName,
            key: roomName.toLowerCase().replace(/\s+/g, '_'),
          })
          .select('id')
          .single();

        if (sectionError) {
          console.error('Section creation error:', sectionError);
          continue;
        }
        sectionId = newSection.id;
      } else {
        sectionId = section.data.id;
      }

      // Get the highest item number in this section for reference continuation
      const { data: existingItems } = await supabase
        .from('report_items')
        .select('findings_json')
        .eq('section_id', sectionId);
      
      let maxItemNumber = 0;
      if (existingItems) {
        for (const item of existingItems) {
          const itemNumber = item.findings_json?.item_number;
          if (itemNumber) {
            const num = parseInt(itemNumber, 10);
            if (!isNaN(num) && num > maxItemNumber) {
              maxItemNumber = num;
            }
          }
        }
      }

      // Add items to the room
      const createdItems = [];
      for (const item of items) {
        // Support both new format (item_name, description, condition, item_number) and legacy format (name, notes)
        const itemName = item.item_name || item.name;
        const itemDescription = item.description || item.notes || null;
        const itemCondition = item.condition || 'good';
        
        // Handle item reference number - use provided or generate sequential
        let itemNumber = item.item_number;
        if (!itemNumber) {
          maxItemNumber++;
          itemNumber = String(maxItemNumber).padStart(3, '0');
        } else {
          const num = parseInt(itemNumber, 10);
          if (!isNaN(num) && num > maxItemNumber) {
            maxItemNumber = num;
          }
        }

        if (!itemName) {
          console.warn('Skipping item without name:', item);
          continue;
        }

        const { data: newItem, error: itemError } = await supabase
          .from('report_items')
          .insert({
            section_id: sectionId,
            room_id: roomId,
            name: itemName,
            condition: 'good', // Store as enum value for database
            notes: itemDescription,
            findings_json: {
              item_number: itemNumber,
              condition_text: itemCondition, // Store full condition text here
              description: itemDescription
            }
          })
          .select()
          .single();

        if (itemError) {
          console.error('Item creation error:', itemError);
          continue;
        }

        createdItems.push(newItem);
      }

      processedRooms.push({
        roomName,
        roomId,
        sectionId,
        itemsCreated: createdItems.length,
      });
    }

    return new Response(JSON.stringify({
      success: true,
      reportId,
      processedRooms,
      totalRooms: processedRooms.length,
      totalItems: processedRooms.reduce((sum, r) => sum + r.itemsCreated, 0),
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    // Log detailed error server-side only
    console.error('Process AI items error:', {
      message: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      timestamp: new Date().toISOString()
    });
    
    // Return generic error to client
    return new Response(JSON.stringify({ 
      error: 'Failed to process items'
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
