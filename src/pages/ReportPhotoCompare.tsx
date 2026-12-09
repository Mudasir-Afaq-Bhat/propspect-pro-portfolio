import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { ArrowLeft, AlertTriangle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useUserRole } from '@/hooks/useUserRole';

interface MediaRow {
  id: string;
  report_id: string;
  item_id: string | null;
  url: string;
  type: string | null;
  caption: string | null;
  room_name: string | null;
  annotations_json: any;
}
interface ItemRow {
  id: string;
  section_id: string;
  name: string;
  condition: string | null;
  notes: string | null;
  item_order: number;
  findings_json: any;
  change_status: 'unchanged' | 'changed' | null;
  change_statement: string | null;
  amendment_baseline_json?: {
    notes?: string | null;
    condition?: string | null;
    condition_text?: string | null;
    change_statement?: string | null;
  } | null;
}

function amended(item: ItemRow | undefined, field: 'notes' | 'condition' | 'condition_text'): boolean {
  if (!item?.amendment_baseline_json) return false;
  const current = field === 'condition_text' ? (item.findings_json?.condition_text ?? null) : ((item as any)[field] ?? null);
  const original = (item.amendment_baseline_json as any)[field] ?? null;
  return String(current ?? '') !== String(original ?? '');
}
interface SectionRow {
  id: string;
  report_id: string;
  title: string;
  section_order: number;
}

const isImage = (m: MediaRow) =>
  (m.type ?? 'image').toLowerCase().startsWith('image') ||
  /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(m.url);

export default function ReportPhotoCompare() {
  const { reportId } = useParams();
  const navigate = useNavigate();
  const { isAdmin, isInspector, loading: roleLoading } = useUserRole();

  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<any>(null);
  const [baseline, setBaseline] = useState<any>(null);
  const [sections, setSections] = useState<SectionRow[]>([]);
  const [items, setItems] = useState<ItemRow[]>([]);
  const [media, setMedia] = useState<MediaRow[]>([]);
  const [mediaItems, setMediaItems] = useState<{ media_id: string; item_id: string }[]>([]);
  const [baseSections, setBaseSections] = useState<SectionRow[]>([]);
  const [baseItems, setBaseItems] = useState<ItemRow[]>([]);
  const [baseMedia, setBaseMedia] = useState<MediaRow[]>([]);
  const [baseMediaItems, setBaseMediaItems] = useState<{ media_id: string; item_id: string }[]>([]);
  const [filter, setFilter] = useState<'all' | 'changed' | 'damage' | 'new_photos' | 'unreviewed'>('all');
  const [lightbox, setLightbox] = useState<{ before?: string; after?: string } | null>(null);
  const [classifying, setClassifying] = useState(false);
  const [statementDraft, setStatementDraft] = useState<Record<string, string>>({});

  const reloadMedia = async () => {
    if (!reportId) return;
    const { data: m } = await supabase
      .from('media')
      .select('id, report_id, item_id, url, type, caption, room_name, annotations_json')
      .eq('report_id', reportId);
    setMedia((m as any) ?? []);
    const ids = ((m as any) ?? []).map((x: any) => x.id);
    if (ids.length) {
      const { data: mi } = await supabase.from('media_items').select('media_id, item_id').in('media_id', ids);
      setMediaItems((mi as any) ?? []);
    } else setMediaItems([]);
    if (report?.baseline_report_id) {
      const { data: bm } = await supabase
        .from('media')
        .select('id, report_id, item_id, url, type, caption, room_name, annotations_json')
        .eq('report_id', report.baseline_report_id);
      setBaseMedia((bm as any) ?? []);
      const bids = ((bm as any) ?? []).map((x: any) => x.id);
      if (bids.length) {
        const { data: bmi } = await supabase.from('media_items').select('media_id, item_id').in('media_id', bids);
        setBaseMediaItems((bmi as any) ?? []);
      } else setBaseMediaItems([]);
    }
  };

  const autoClassifyRan = useRef(false);
  const runAutoClassify = async () => {
    if (!reportId) return;
    setClassifying(true);
    try {
      const { data, error } = await supabase.functions.invoke('classify-room-photos', {
        body: { report_id: reportId },
      });
      if (error) throw error;
      await reloadMedia();
      const stillEmpty = (data as any)?.still_empty ?? 0;
      const skippedLow = (data as any)?.skipped_low_confidence ?? 0;
      if (stillEmpty + skippedLow > 0) {
        toast.message(`${stillEmpty + skippedLow} item${stillEmpty + skippedLow === 1 ? '' : 's'} left without a photo — upload more or assign manually`);
      }
    } catch (e: any) {
      toast.error(e?.message ?? 'Auto-classification failed');
    } finally {
      setClassifying(false);
    }
  };

  useEffect(() => {
    if (!reportId) return;
    (async () => {
      setLoading(true);
      try {
        const { data: r } = await supabase
          .from('reports')
          .select('id, report_number, type, baseline_report_id, property:properties(address_line1, city)')
          .eq('id', reportId)
          .maybeSingle();
        if (!r) { toast.error('Report not found'); return; }
        setReport(r);

        const [{ data: s }, { data: i }, { data: m }] = await Promise.all([
          supabase.from('report_sections').select('id, report_id, title, section_order').eq('report_id', reportId).order('section_order'),
          supabase.from('report_items').select('id, section_id, name, condition, notes, item_order, findings_json, change_status, change_statement, amendment_baseline_json').in('section_id',
            ((await supabase.from('report_sections').select('id').eq('report_id', reportId)).data ?? []).map((x: any) => x.id)
          ).order('item_order'),
          supabase.from('media').select('id, report_id, item_id, url, type, caption, room_name, annotations_json').eq('report_id', reportId),
        ]);
        setSections((s as any) ?? []);
        setItems((i as any) ?? []);
        setMedia((m as any) ?? []);

        const mediaIds = ((m as any) ?? []).map((x: any) => x.id);
        if (mediaIds.length) {
          const { data: mi } = await supabase.from('media_items').select('media_id, item_id').in('media_id', mediaIds);
          setMediaItems((mi as any) ?? []);
        }

        if (r.baseline_report_id) {
          const { data: br } = await supabase
            .from('reports')
            .select('id, report_number, type, finalized_at')
            .eq('id', r.baseline_report_id)
            .maybeSingle();
          setBaseline(br);

          const { data: bs } = await supabase
            .from('report_sections')
            .select('id, report_id, title, section_order')
            .eq('report_id', r.baseline_report_id)
            .order('section_order');
          setBaseSections((bs as any) ?? []);

          const baseSectionIds = (bs ?? []).map((x: any) => x.id);
          const [{ data: bi }, { data: bm }] = await Promise.all([
            baseSectionIds.length
              ? supabase.from('report_items').select('id, section_id, name, condition, notes, item_order, findings_json, change_status, change_statement, amendment_baseline_json').in('section_id', baseSectionIds).order('item_order')
              : Promise.resolve({ data: [] as any }),
            supabase.from('media').select('id, report_id, item_id, url, type, caption, room_name, annotations_json').eq('report_id', r.baseline_report_id),
          ]);
          setBaseItems((bi as any) ?? []);
          setBaseMedia((bm as any) ?? []);
          const baseMediaIds = ((bm as any) ?? []).map((x: any) => x.id);
          if (baseMediaIds.length) {
            const { data: bmi } = await supabase.from('media_items').select('media_id, item_id').in('media_id', baseMediaIds);
            setBaseMediaItems((bmi as any) ?? []);
          }
        }
      } catch (e: any) {
        toast.error(e.message ?? 'Failed to load comparison');
      } finally {
        setLoading(false);
      }
    })();
  }, [reportId]);

  // Auto-classify on mount once media is loaded and there are unclassified eligible images.
  useEffect(() => {
    if (loading || classifying || autoClassifyRan.current) return;
    if (!report?.baseline_report_id) return;
    const needs =
      media.some(m => isImage(m) && m.annotations_json?.source !== 'baseline' && !m.annotations_json?.auto_classified) ||
      baseMedia.some(m => isImage(m) && !m.annotations_json?.auto_classified);
    if (!needs) return;
    autoClassifyRan.current = true;
    runAutoClassify();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, media, baseMedia, report?.baseline_report_id]);

  // Pair items: prefer matching baseline item id stored on cloned media; fall back to name match within same section title.
  const pairs = useMemo(() => {
    type Pair = {
      sectionTitle: string;
      item: ItemRow | null;
      baseItem: ItemRow | null;
      beforePhotos: MediaRow[];
      afterPhotos: MediaRow[];
    };

    const baseItemById = new Map(baseItems.map(i => [i.id, i]));
    const baseSectionById = new Map(baseSections.map(s => [s.id, s]));
    const sectionTitleOf = (id: string | null) => id ? sections.find(s => s.id === id)?.title ?? '' : '';
    const baseSectionTitleOf = (id: string | null) => id ? baseSectionById.get(id)?.title ?? '' : '';

    // Establish item -> baseItem mapping using baseline-tagged media on the current report
    const itemToBaseItem = new Map<string, string>();
    for (const m of media) {
      const src = m.annotations_json?.source;
      const originItem = m.annotations_json?.origin_item_id;
      if (src === 'baseline' && m.item_id && originItem && !itemToBaseItem.has(m.item_id)) {
        itemToBaseItem.set(m.item_id, String(originItem));
      }
    }

    // Fallback: name + section title match
    const matchByName = (it: ItemRow) => {
      if (itemToBaseItem.has(it.id)) return baseItemById.get(itemToBaseItem.get(it.id)!) ?? null;
      const sectTitle = sectionTitleOf(it.section_id);
      const cand = baseItems.find(b =>
        b.name.trim().toLowerCase() === it.name.trim().toLowerCase() &&
        baseSectionTitleOf(b.section_id).trim().toLowerCase() === sectTitle.trim().toLowerCase()
      );
      return cand ?? null;
    };

    // Build item -> media[] maps using join table (union with legacy media.item_id)
    const mediaById = new Map(media.map(m => [m.id, m]));
    const baseMediaById = new Map(baseMedia.map(m => [m.id, m]));
    const itemToMedia = new Map<string, MediaRow[]>();
    const baseItemToMedia = new Map<string, MediaRow[]>();
    const assignedMediaIds = new Set<string>();
    const assignedBaseMediaIds = new Set<string>();
    const pushUniq = (map: Map<string, MediaRow[]>, key: string, m: MediaRow) => {
      const arr = map.get(key) ?? [];
      if (!arr.some(x => x.id === m.id)) arr.push(m);
      map.set(key, arr);
    };
    for (const link of mediaItems) {
      const m = mediaById.get(link.media_id);
      if (m && isImage(m)) { pushUniq(itemToMedia, link.item_id, m); assignedMediaIds.add(m.id); }
    }
    for (const m of media) {
      if (m.item_id && isImage(m)) { pushUniq(itemToMedia, m.item_id, m); assignedMediaIds.add(m.id); }
    }
    for (const link of baseMediaItems) {
      const m = baseMediaById.get(link.media_id);
      if (m && isImage(m)) { pushUniq(baseItemToMedia, link.item_id, m); assignedBaseMediaIds.add(m.id); }
    }
    for (const m of baseMedia) {
      if (m.item_id && isImage(m)) { pushUniq(baseItemToMedia, m.item_id, m); assignedBaseMediaIds.add(m.id); }
    }

    const result: Pair[] = [];
    const usedBaseItemIds = new Set<string>();

    const sortedSections = [...sections].sort((a, b) => a.section_order - b.section_order);
    for (const sec of sortedSections) {
      const sectionItems = items.filter(i => i.section_id === sec.id).sort((a, b) => a.item_order - b.item_order);
      for (const it of sectionItems) {
        const baseIt = matchByName(it);
        if (baseIt) usedBaseItemIds.add(baseIt.id);

        const after = (itemToMedia.get(it.id) ?? []).filter(m => m.annotations_json?.source !== 'baseline');
        const before = baseIt
          ? (baseItemToMedia.get(baseIt.id) ?? [])
          : (itemToMedia.get(it.id) ?? []).filter(m => m.annotations_json?.source === 'baseline');

        result.push({ sectionTitle: sec.title, item: it, baseItem: baseIt, beforePhotos: before, afterPhotos: after });
      }

      // Synthetic "Room photos" row for media not linked to ANY item in this section
      const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();
      const baseSec = baseSections.find(b => norm(b.title) === norm(sec.title));
      const afterRoom = media.filter(m =>
        !assignedMediaIds.has(m.id) &&
        m.annotations_json?.source !== 'baseline' &&
        isImage(m) &&
        norm(m.room_name) === norm(sec.title)
      );
      const beforeRoom = baseSec
        ? baseMedia.filter(m =>
            !assignedBaseMediaIds.has(m.id) &&
            isImage(m) &&
            norm(m.room_name) === norm(baseSec.title)
          )
        : [];
      if (afterRoom.length || beforeRoom.length) {
        result.push({ sectionTitle: sec.title, item: null, baseItem: null, beforePhotos: beforeRoom, afterPhotos: afterRoom });
      }
    }
    for (const bi of baseItems) {
      if (usedBaseItemIds.has(bi.id)) continue;
      const before = baseItemToMedia.get(bi.id) ?? [];
      result.push({
        sectionTitle: baseSectionTitleOf(bi.section_id),
        item: null,
        baseItem: bi,
        beforePhotos: before,
        afterPhotos: [],
      });
    }

    return result;
  }, [sections, items, media, mediaItems, baseSections, baseItems, baseMedia, baseMediaItems]);

  const grouped = useMemo(() => {
    const map = new Map<string, typeof pairs>();
    for (const p of pairs) {
      const list = map.get(p.sectionTitle) ?? [];
      list.push(p);
      map.set(p.sectionTitle, list);
    }
    return Array.from(map.entries());
  }, [pairs]);

  const passesFilter = (p: typeof pairs[number]) => {
    if (filter === 'all') return true;
    if (filter === 'changed') return p.item && p.baseItem && (p.item.condition ?? '') !== (p.baseItem.condition ?? '');
    if (filter === 'damage') return p.item?.condition === 'damaged' || p.item?.findings_json?.damage_flagged === true;
    if (filter === 'new_photos') return p.afterPhotos.length > 0;
    if (filter === 'unreviewed') return p.item ? !p.item.change_status : false;
    return true;
  };

  const flagDamage = async (itemId: string, current: ItemRow) => {
    const findings = { ...(current.findings_json ?? {}), damage_flagged: true };
    const { error } = await supabase.from('report_items').update({
      condition: 'damaged' as any,
      findings_json: findings,
    }).eq('id', itemId);
    if (error) { toast.error(error.message); return; }
    setItems(prev => prev.map(i => i.id === itemId ? { ...i, condition: 'damaged', findings_json: findings } : i));
    toast.success('Marked as damaged');
  };

  const setChangeStatus = async (item: ItemRow, status: 'unchanged' | 'changed') => {
    const prevStatus = item.change_status;
    // Optimistic
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, change_status: status } : i));
    const { error } = await supabase
      .from('report_items')
      .update({ change_status: status } as any)
      .eq('id', item.id);
    if (error) {
      setItems(prev => prev.map(i => i.id === item.id ? { ...i, change_status: prevStatus } : i));
      toast.error(error.message);
    }
  };

  const saveStatement = async (item: ItemRow, text: string) => {
    const clean = text.trim() || null;
    if ((item.change_statement ?? null) === clean) return;
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, change_statement: clean } : i));
    const { error } = await supabase
      .from('report_items')
      .update({ change_statement: clean } as any)
      .eq('id', item.id);
    if (error) toast.error(error.message);
  };

  if (roleLoading || loading) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading comparison...</div>;
  }

  if (!isAdmin && !isInspector) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card className="max-w-md">
          <CardHeader><CardTitle>Restricted</CardTitle></CardHeader>
          <CardContent>You don't have permission to view the photo comparison.</CardContent>
        </Card>
      </div>
    );
  }

  if (!report?.baseline_report_id) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card className="max-w-md">
          <CardHeader><CardTitle>No baseline</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p>This report wasn't pre-filled from a Check-In, so there's nothing to compare.</p>
            <Button variant="outline" onClick={() => navigate(`/reports/${reportId}`)}>Back to report</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b sticky top-0 z-30 bg-background/95 backdrop-blur">
        <div className="container mx-auto px-3 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center gap-3 sm:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <Button variant="ghost" size="icon" onClick={() => navigate(`/reports/${reportId}`)}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold truncate">
                Compare: Check-In #{baseline?.report_number ?? '—'} → Check-Out #{report?.report_number ?? '—'}
              </h1>
              <p className="text-xs text-muted-foreground truncate">
                {report?.property?.address_line1}{report?.property?.city ? `, ${report.property.city}` : ''}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1 items-center">
            {classifying && (
              <div className="flex items-center gap-1 text-xs text-muted-foreground mr-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Classifying photos…
              </div>
            )}
            {([
              ['all', 'All'],
              ['changed', 'Changed condition'],
              ['damage', 'New damage'],
              ['new_photos', 'New photos only'],
              ['unreviewed', 'Unreviewed'],
            ] as const).map(([k, label]) => (
              <Button
                key={k}
                size="sm"
                variant={filter === k ? 'default' : 'outline'}
                onClick={() => setFilter(k as any)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
      </div>

      <div className="container mx-auto px-3 sm:px-6 py-4 space-y-6">
        {grouped.map(([sectionTitle, sectionPairs]) => {
          const visible = sectionPairs.filter(passesFilter);
          if (visible.length === 0) return null;
          return (
            <Card key={sectionTitle}>
              <CardHeader className="py-3">
                <CardTitle className="text-base">{sectionTitle || 'Untitled section'}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {visible.map((p, idx) => {
                  const isRoomRow = !p.item && !p.baseItem;
                  const itemName = isRoomRow ? 'Room photos' : (p.item?.name ?? p.baseItem?.name ?? 'Item');
                  const conditionChanged = p.item && p.baseItem && (p.item.condition ?? '') !== (p.baseItem.condition ?? '');
                  const removed = !isRoomRow && !p.item && p.baseItem;
                  const added = !isRoomRow && p.item && !p.baseItem;
                  return (
                    <div key={(p.item?.id ?? p.baseItem?.id ?? `room-${idx}`) + ''} className={`border rounded-md p-3 space-y-3 ${isRoomRow ? 'bg-muted/30' : ''}`}>
                      <div className="flex flex-wrap items-center gap-2 justify-between">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="font-medium truncate">{itemName}</span>
                          {isRoomRow && <Badge variant="secondary">Unassigned to item</Badge>}
                          {removed && <Badge variant="destructive">Removed</Badge>}
                          {added && <Badge>Added</Badge>}
                          {conditionChanged && (
                            <Badge variant="destructive" className="gap-1">
                              {p.baseItem?.condition ?? '—'} → {p.item?.condition ?? '—'}
                            </Badge>
                          )}
                          {!conditionChanged && p.item?.condition && (
                            <Badge variant="secondary">{p.item.condition}</Badge>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <PhotoColumn label="Before (Check-In)" photos={p.beforePhotos} accent="muted" onOpen={(url) => setLightbox({ before: url, after: p.afterPhotos[0]?.url })} />
                        <PhotoColumn label="After (Check-Out)" photos={p.afterPhotos} accent="primary" onOpen={(url) => setLightbox({ before: p.beforePhotos[0]?.url, after: url })} />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                        <div className="space-y-2">
                          <div>
                            <div className="text-xs uppercase tracking-wide text-muted-foreground mb-1">Before Description</div>
                            <div className={`text-muted-foreground ${amended(p.baseItem, 'notes') ? 'font-serif font-bold text-foreground' : ''}`}>{p.baseItem?.notes || <span className="italic">—</span>}{amended(p.baseItem, 'notes') && <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">Amended</span>}</div>
                          </div>
                          <div>
                            <div className="text-xs uppercase tracking-wide text-muted-foreground mb-1">Before Condition</div>
                            <div className={`text-muted-foreground ${amended(p.baseItem, 'condition_text') || amended(p.baseItem, 'condition') ? 'font-serif font-bold text-foreground' : ''}`}>{p.baseItem?.findings_json?.condition_text || <span className="italic">—</span>}{(amended(p.baseItem, 'condition_text') || amended(p.baseItem, 'condition')) && <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">Amended</span>}</div>
                          </div>
                        </div>
                        <div className="space-y-2">
                          <div>
                            <div className="text-xs uppercase tracking-wide text-muted-foreground mb-1">After Description</div>
                            <div className={amended(p.item, 'notes') ? 'font-serif font-bold' : ''}>{p.item?.notes || <span className="italic text-muted-foreground">—</span>}{amended(p.item, 'notes') && <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">Amended</span>}</div>
                          </div>
                          <div>
                            <div className="text-xs uppercase tracking-wide text-muted-foreground mb-1">After Condition</div>
                            <div className={(amended(p.item, 'condition_text') || amended(p.item, 'condition')) ? 'font-serif font-bold' : ''}>{p.item?.findings_json?.condition_text || <span className="italic text-muted-foreground">—</span>}{(amended(p.item, 'condition_text') || amended(p.item, 'condition')) && <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">Amended</span>}</div>
                          </div>
                        </div>
                      </div>


                      {p.item && !isRoomRow && (
                        <div className="border-t pt-3 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs uppercase tracking-wide text-muted-foreground">Changed from Check-In?</span>
                            <div className="flex gap-1">
                              <Button
                                size="sm"
                                variant={p.item.change_status === 'unchanged' ? 'default' : 'outline'}
                                onClick={() => setChangeStatus(p.item!, 'unchanged')}
                              >
                                Unchanged
                              </Button>
                              <Button
                                size="sm"
                                variant={p.item.change_status === 'changed' ? 'default' : 'outline'}
                                onClick={() => setChangeStatus(p.item!, 'changed')}
                              >
                                Changed
                              </Button>
                            </div>
                            {!p.item.change_status && (
                              <Badge variant="secondary">Unreviewed</Badge>
                            )}
                          </div>
                          {p.item.change_status === 'changed' && (
                            <textarea
                              className="w-full text-sm rounded-md border bg-background px-3 py-2 min-h-[64px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              placeholder="Describe what changed since the Check-In…"
                              defaultValue={p.item.change_statement ?? ''}
                              onChange={(e) => setStatementDraft(d => ({ ...d, [p.item!.id]: e.target.value }))}
                              onBlur={(e) => saveStatement(p.item!, statementDraft[p.item!.id] ?? e.target.value)}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          );
        })}

        {grouped.every(([, ps]) => ps.filter(passesFilter).length === 0) && (
          <div className="text-center text-muted-foreground py-12">Nothing matches the current filter.</div>
        )}
      </div>

      <Dialog open={!!lightbox} onOpenChange={(o) => !o && setLightbox(null)}>
        <DialogContent className="max-w-5xl">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-2">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">Before</div>
              {lightbox?.before ? (
                <img src={lightbox.before} alt="Before" className="w-full h-auto rounded border" />
              ) : (
                <div className="aspect-video bg-muted rounded border flex items-center justify-center text-muted-foreground text-sm">No baseline photo</div>
              )}
            </div>
            <div className="space-y-2">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">After</div>
              {lightbox?.after ? (
                <img src={lightbox.after} alt="After" className="w-full h-auto rounded border" />
              ) : (
                <div className="aspect-video bg-muted rounded border flex items-center justify-center text-muted-foreground text-sm">No check-out photo</div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PhotoColumn({
  label, photos, accent, onOpen,
}: { label: string; photos: MediaRow[]; accent: 'muted' | 'primary'; onOpen: (url: string) => void }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
        <Badge variant={accent === 'primary' ? 'default' : 'secondary'}>{photos.length}</Badge>
      </div>
      {photos.length === 0 ? (
        <div className="aspect-video rounded border border-dashed flex items-center justify-center text-muted-foreground text-sm">
          No photos
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {photos.map(p => (
            <button
              key={p.id}
              type="button"
              onClick={() => onOpen(p.url)}
              className="aspect-square rounded overflow-hidden border hover:ring-2 hover:ring-primary transition"
            >
              <img src={p.url} alt={p.caption ?? ''} className="w-full h-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
