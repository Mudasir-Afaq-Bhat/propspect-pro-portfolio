import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const AI_API_URL = Deno.env.get('AI_API_URL') ?? 'https://api.openai.com/v1/chat/completions';
const MODEL = Deno.env.get('AI_MODEL');
const CONFIDENCE_THRESHOLD = 0.6;
const FORCE_ASSIGN_MIN_CONFIDENCE = 0.5;
const IMAGES_PER_CALL = 6;
const CONCURRENCY = 4;
const INTER_WAVE_DELAY_MS = 150;
const MAX_RETRIES = 3;

interface Item { id: string; name: string; notes: string | null; section_id: string }
interface Section { id: string; title: string }
interface MediaRow {
  id: string;
  url: string;
  type: string | null;
  item_id: string | null;
  room_name: string | null;
  annotations_json: any;
}

const isImage = (m: MediaRow) =>
  (m.type ?? 'image').toLowerCase().startsWith('image') ||
  /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(m.url);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Match = { photo_index: number; section_index: number; item_number: number; confidence: number };

async function aiCall(apiKey: string, body: unknown): Promise<{ ok: true; content: string } | { ok: false; rateLimited: boolean }> {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const res = await fetch(AI_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const json = await res.json();
      const content = json?.choices?.[0]?.message?.content;
      if (!content) return { ok: false, rateLimited: false };
      return { ok: true, content };
    }
    const txt = await res.text().catch(() => '');
    const retryable = res.status === 429 || res.status === 503;
    console.error(`AI provider ${res.status} (attempt ${attempt + 1}): ${txt.slice(0, 200)}`);
    if (!retryable || attempt === MAX_RETRIES) return { ok: false, rateLimited: res.status === 429 };
    await sleep((Math.pow(2, attempt) * 1000) + Math.floor(Math.random() * 500));
  }
  return { ok: false, rateLimited: true };
}

function buildTaxonomyText(sections: Section[], itemsBySection: Map<string, Item[]>) {
  return sections.map((s, si) => {
    const its = itemsBySection.get(s.id) ?? [];
    const itemLines = its.map((it, i) => `    ${i + 1}) ${it.name}${it.notes ? ` — ${it.notes.slice(0, 60)}` : ''}`).join('\n');
    return `Section ${si + 1}: ${s.title}\n${itemLines || '    (no items)'}`;
  }).join('\n\n');
}

async function classifyBatch(
  apiKey: string,
  photos: MediaRow[],
  sections: Section[],
  itemsBySection: Map<string, Item[]>,
): Promise<{ ok: true; matches: Match[] } | { ok: false; rateLimited: boolean }> {
  const taxonomy = buildTaxonomyText(sections, itemsBySection);
  const hintLines = photos.map((p, i) => `Photo ${i + 1}: uploaded for room "${p.room_name ?? 'unknown'}"`).join('\n');

  const prompt = `You are tagging ${photos.length} inspection photos. For EACH photo, list every item that is clearly the primary or a major secondary subject in that photo.

Taxonomy of sections and items:
${taxonomy}

Photos:
${hintLines}

STRICT RULES — read carefully:
- Only tag an item if it is the actual main subject visible in the photo.
- DO NOT tag an item just because a related object is nearby. Common mistakes to avoid:
  * A lamp, light fitting, or pendant is NOT the "ceiling".
  * Cutlery, plates, dishes, or food on a counter are NOT the "walls".
  * A dishwasher, oven, fridge, or other appliance is NOT the "flooring".
  * A toaster, kettle, or small appliance is NOT the "table".
  * A picture frame on a wall is NOT the "ceiling" or "flooring".
- A photo with no clear inspection subject (e.g. blurred, wide overview only) returns an empty list for that photo.
- Use the room hint to prefer items from the matching section, but never invent matches.
- Confidence (0..1) reflects how clearly each tagged item is visible as a real subject.

Return ONLY JSON in this exact shape:
{"results": [
  {"photo_index": 1, "matches": [{"section_index": <1..${sections.length}>, "item_number": <1..N>, "confidence": <0..1>}, ...]},
  ...
]}
Include one entry per photo in order, even if matches is empty.`;

  const content: any[] = [{ type: 'text', text: prompt }];
  for (const p of photos) content.push({ type: 'image_url', image_url: { url: p.url } });

  const r = await aiCall(apiKey, {
    model: MODEL,
    messages: [{ role: 'user', content }],
    response_format: { type: 'json_object' },
  });
  if (!r.ok) return r;
  try {
    const parsed = JSON.parse(r.content);
    const results = Array.isArray(parsed.results) ? parsed.results : [];
    const matches: Match[] = [];
    for (const entry of results) {
      const pi = Number(entry.photo_index);
      if (!Number.isFinite(pi) || pi < 1 || pi > photos.length) continue;
      const raw = Array.isArray(entry.matches) ? entry.matches : [];
      for (const m of raw) {
        const si = Number(m.section_index);
        const inum = Number(m.item_number);
        const conf = Math.max(0, Math.min(1, Number(m.confidence)));
        if (!Number.isFinite(si) || !Number.isFinite(inum) || !Number.isFinite(conf)) continue;
        if (si < 1 || si > sections.length) continue;
        matches.push({ photo_index: pi, section_index: si, item_number: inum, confidence: conf });
      }
    }
    return { ok: true, matches };
  } catch {
    return { ok: false, rateLimited: false };
  }
}

async function pickBestPhotoForItem(
  apiKey: string,
  item: Item,
  sectionTitle: string,
  candidates: MediaRow[],
): Promise<{ media_id: string; confidence: number } | null> {
  if (!candidates.length) return null;
  const prompt = `Choose the single photo (1..${candidates.length}) that BEST shows the inspection item "${item.name}" in room "${sectionTitle}".

STRICT: If NONE of the candidate photos clearly show "${item.name}" as the actual subject (not just a related object nearby), return {"photo_number": 0, "confidence": 0}.
Do NOT pick a lamp for a ceiling, cutlery for walls, an appliance for flooring, or a small appliance for a table.

Return ONLY JSON: {"photo_number": <0..${candidates.length}>, "confidence": <0..1>}`;

  const content: any[] = [{ type: 'text', text: prompt }];
  for (const c of candidates) content.push({ type: 'image_url', image_url: { url: c.url } });

  const r = await aiCall(apiKey, {
    model: MODEL,
    messages: [{ role: 'user', content }],
    response_format: { type: 'json_object' },
  });
  if (!r.ok) return null;
  try {
    const parsed = JSON.parse(r.content);
    const n = Number(parsed.photo_number);
    if (!Number.isFinite(n) || n < 1 || n > candidates.length) return null;
    const conf = Math.max(0, Math.min(1, Number(parsed.confidence) || 0));
    return { media_id: candidates[n - 1].id, confidence: conf };
  } catch {
    return null;
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing authorization' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const aiApiKey = Deno.env.get('AI_API_KEY');
    if (!aiApiKey || !MODEL) {
      return new Response(JSON.stringify({
        error: !aiApiKey ? 'AI_API_KEY not configured' : 'AI_MODEL not configured',
      }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const authedClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await authedClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: 'Invalid token' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const callerId = userData.user.id;

    const body = await req.json().catch(() => ({}));
    const reportId: string | undefined = body?.report_id;
    if (!reportId || typeof reportId !== 'string') {
      return new Response(JSON.stringify({ error: 'report_id required' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(supabaseUrl, serviceKey);

    const { data: profile } = await admin.from('profiles').select('org_id').eq('id', callerId).maybeSingle();
    const { data: report } = await admin
      .from('reports')
      .select('id, org_id, baseline_report_id')
      .eq('id', reportId).maybeSingle();
    if (!report) {
      return new Response(JSON.stringify({ error: 'Report not found' }), {
        status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!profile || profile.org_id !== report.org_id) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const targets = [report.id, report.baseline_report_id].filter(Boolean) as string[];
    let totalProcessed = 0;
    let totalAssigned = 0;
    let totalLinks = 0;
    let totalForceAssigned = 0;
    let totalRateLimited = 0;
    let totalStillEmpty = 0;
    let totalSkippedLowConfidence = 0;

    for (const rid of targets) {
      const { data: sectionsRaw } = await admin
        .from('report_sections').select('id, title, section_order').eq('report_id', rid).order('section_order');
      const sections: Section[] = (sectionsRaw ?? []).map((s: any) => ({ id: s.id, title: s.title }));
      if (!sections.length) continue;

      const sectionIds = sections.map(s => s.id);
      const { data: itemsRaw } = await admin
        .from('report_items').select('id, section_id, name, notes, item_order')
        .in('section_id', sectionIds).order('item_order');
      const items: Item[] = (itemsRaw ?? []).map((i: any) => ({
        id: i.id, section_id: i.section_id, name: i.name, notes: i.notes,
      }));
      const itemsBySection = new Map<string, Item[]>();
      for (const s of sections) itemsBySection.set(s.id, []);
      for (const it of items) itemsBySection.get(it.section_id)?.push(it);

      const { data: allMedia } = await admin
        .from('media')
        .select('id, url, type, item_id, room_name, annotations_json')
        .eq('report_id', rid);

      const eligible: MediaRow[] = ((allMedia as any) ?? []).filter((m: MediaRow) =>
        isImage(m) &&
        !m.annotations_json?.auto_classified &&
        m.annotations_json?.source !== 'baseline'
      );

      // ---------- Pass 1: batched classification ----------
      // Split into batches of IMAGES_PER_CALL, run CONCURRENCY waves in parallel
      const batches: MediaRow[][] = [];
      for (let i = 0; i < eligible.length; i += IMAGES_PER_CALL) {
        batches.push(eligible.slice(i, i + IMAGES_PER_CALL));
      }

      for (let w = 0; w < batches.length; w += CONCURRENCY) {
        const wave = batches.slice(w, w + CONCURRENCY);
        const waveResults = await Promise.all(wave.map(async (batch) => {
          try {
            const r = await classifyBatch(aiApiKey, batch, sections, itemsBySection);
            return { batch, r };
          } catch (e) {
            console.error('classifyBatch error', e);
            return { batch, r: { ok: false as const, rateLimited: false } };
          }
        }));

        for (const { batch, r } of waveResults) {
          totalProcessed += batch.length;
          if (!r.ok) {
            if (r.rateLimited) totalRateLimited += batch.length;
            continue;
          }
          // Group matches by photo_index
          const byPhoto = new Map<number, Match[]>();
          for (const m of r.matches) {
            if (!byPhoto.has(m.photo_index)) byPhoto.set(m.photo_index, []);
            byPhoto.get(m.photo_index)!.push(m);
          }
          for (let pi = 0; pi < batch.length; pi++) {
            const media = batch[pi];
            const ms = byPhoto.get(pi + 1) ?? [];
            const qualifying = ms.filter((m) => {
              if (m.confidence < CONFIDENCE_THRESHOLD) return false;
              const sec = sections[m.section_index - 1];
              if (!sec) return false;
              const its = itemsBySection.get(sec.id) ?? [];
              return m.item_number >= 1 && m.item_number <= its.length;
            });
            const merged = {
              ...(media.annotations_json ?? {}),
              auto_classified: true,
              matches: ms,
              model: MODEL,
              classified_at: new Date().toISOString(),
            };
            if (qualifying.length > 0) {
              qualifying.sort((a, b) => b.confidence - a.confidence);
              const links = qualifying.map((q) => {
                const sec = sections[q.section_index - 1];
                const its = itemsBySection.get(sec.id)!;
                return {
                  media_id: media.id,
                  item_id: its[q.item_number - 1].id,
                  confidence: q.confidence,
                  auto_classified: true,
                };
              });
              const { error: linkErr } = await admin
                .from('media_items')
                .upsert(links, { onConflict: 'media_id,item_id' });
              if (linkErr) console.error('media_items upsert error', linkErr);
              else totalLinks += links.length;

              const primaryItemId = links[0].item_id;
              await admin
                .from('media')
                .update({ item_id: primaryItemId, annotations_json: merged })
                .eq('id', media.id);
              totalAssigned++;
            } else {
              await admin
                .from('media')
                .update({ annotations_json: merged })
                .eq('id', media.id);
            }
          }
        }
        if (w + CONCURRENCY < batches.length) await sleep(INTER_WAVE_DELAY_MS);
      }

      // ---------- Pass 2: force-assign with confidence floor ----------
      const { data: mediaAfter } = await admin
        .from('media')
        .select('id, url, type, item_id, room_name, annotations_json')
        .eq('report_id', rid);
      const eligibleAll: MediaRow[] = ((mediaAfter as any) ?? []).filter((m: MediaRow) =>
        isImage(m) && m.annotations_json?.source !== 'baseline'
      );
      const mediaById = new Map(eligibleAll.map(m => [m.id, m]));
      const mediaIds = eligibleAll.map(m => m.id);
      const { data: links } = mediaIds.length
        ? await admin.from('media_items').select('media_id, item_id').in('media_id', mediaIds)
        : { data: [] as any };

      const itemHasPhoto = new Set<string>();
      for (const l of (links ?? [])) itemHasPhoto.add((l as any).item_id);
      for (const m of eligibleAll) if (m.item_id) itemHasPhoto.add(m.item_id);

      const norm = (s: string | null) => (s ?? '').trim().toLowerCase();

      for (const sec of sections) {
        const its = itemsBySection.get(sec.id) ?? [];
        const roomMatched = eligibleAll.filter(m => norm(m.room_name) === norm(sec.title));
        const linkedToSection = new Set<string>();
        for (const l of (links ?? [])) {
          const itemId = (l as any).item_id;
          if (its.some(it => it.id === itemId)) linkedToSection.add((l as any).media_id);
        }
        const linkedPool = Array.from(linkedToSection).map(id => mediaById.get(id)).filter(Boolean) as MediaRow[];
        // Tightened: room-matched first, else photos already linked to items in this section. NO cross-room fallback.
        const sectionPhotoPool: MediaRow[] = roomMatched.length ? roomMatched : linkedPool;

        for (const it of its) {
          if (itemHasPhoto.has(it.id)) continue;
          if (!sectionPhotoPool.length) { totalStillEmpty++; continue; }

          const candidates = sectionPhotoPool.slice(0, 8);
          const pick = await pickBestPhotoForItem(aiApiKey, it, sec.title, candidates);
          if (!pick || pick.confidence < FORCE_ASSIGN_MIN_CONFIDENCE) {
            totalSkippedLowConfidence++;
            await sleep(150);
            continue;
          }
          await admin.from('media_items').upsert(
            [{ media_id: pick.media_id, item_id: it.id, confidence: pick.confidence, auto_classified: true }],
            { onConflict: 'media_id,item_id' },
          );
          totalForceAssigned++;
          itemHasPhoto.add(it.id);
          await sleep(150);
        }
      }
    }

    return new Response(JSON.stringify({
      success: true,
      processed: totalProcessed,
      assigned: totalAssigned,
      links_created: totalLinks,
      force_assigned: totalForceAssigned,
      skipped_low_confidence: totalSkippedLowConfidence,
      still_empty: totalStillEmpty,
      rate_limited: totalRateLimited,
    }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e: any) {
    console.error('classify-room-photos fatal', e);
    return new Response(JSON.stringify({ error: e?.message ?? 'Unknown error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
