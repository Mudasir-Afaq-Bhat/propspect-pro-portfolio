import { useState, useEffect, useRef } from 'react';
import { AmendedDiff } from '@/utils/amendmentDiff';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Plus, Trash2, ArrowLeft, Pencil, Sparkles, Image as ImageIcon, FileText, ChevronDown, ChevronRight, Music, CheckCircle, RefreshCw, Loader2, GripVertical, RotateCw } from 'lucide-react';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { toast } from 'sonner';
import { ReportExport } from '@/components/ReportExport';
import { AIProcessingStatus } from '@/components/AIProcessingStatus';
import { RoomMediaCapture } from '@/components/RoomMediaCapture';
import { compressImage } from '@/utils/imageCompression';
import { toJpegFile, audioInfo, fetchWithRetry } from '@/utils/mediaUpload';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useUserRole } from '@/hooks/useUserRole';
import { AssignReportTenantsDialog } from '@/components/AssignReportTenantsDialog';
import { saveReportOffline, loadReportOffline } from '@/utils/offlineReports';
import { captureUploadQueue, type QueueItem } from '@/utils/captureUploadQueue';
import { Download, CloudOff } from 'lucide-react';
import { InspectionChecklistEditor } from '@/components/InspectionChecklistEditor';


interface Room {
  id: string;
  name: string;
  room_order: number;
}

interface ReportItem {
  id: string;
  name: string;
  condition: string;
  notes: string;
  room_id: string;
  section_id: string;
  image_url?: string;
  findings_json?: {
    item_number?: string;
    condition_text?: string;
    description?: string;
  };
  change_status?: 'unchanged' | 'changed' | null;
  change_statement?: string | null;
  amendment_baseline_json?: {
    notes?: string | null;
    condition?: string | null;
    condition_text?: string | null;
    change_statement?: string | null;
    captured_at?: string;
  } | null;
}

// Loose room-name comparison (ignores case, spacing and punctuation)
const normalizeRoomName = (v?: string | null) =>
  (v || '').toLowerCase().replace(/[^a-z0-9]/g, '').trim();

// Does a media row belong to this room?
function mediaBelongsToRoom(m: any, roomName: string, itemIds: string[]) {
  if (m.item_id && itemIds.includes(m.item_id)) return true;
  const target = normalizeRoomName(roomName);
  if (!target) return false;
  if (m.room_name) return normalizeRoomName(m.room_name) === target;
  const captionRoom = (m.caption || '').split(' - ')[0];
  return normalizeRoomName(captionRoom) === target;
}

// Detect whether a given item field differs from its amendment baseline snapshot
function isFieldAmended(
  item: Pick<ReportItem, 'amendment_baseline_json' | 'notes' | 'condition' | 'change_statement' | 'findings_json'>,
  field: 'notes' | 'condition' | 'condition_text' | 'change_statement'
): boolean {
  const baseline = item.amendment_baseline_json;
  if (!baseline) return false;
  const current =
    field === 'condition_text'
      ? (item.findings_json?.condition_text ?? null)
      : ((item as any)[field] ?? null);
  const original = (baseline as any)[field] ?? null;
  return String(current ?? '') !== String(original ?? '');
}

const AMEND_CLASS = 'font-serif font-bold';



function SortableWrapper({
  id,
  enabled,
  className,
  children,
}: {
  id: string;
  enabled: boolean;
  className?: string;
  children: (handle: { attributes: any; listeners: any; isDragging: boolean }) => React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled: !enabled,
  });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };
  return (
    <div ref={setNodeRef} style={style} className={className}>
      {children({ attributes, listeners, isDragging })}
    </div>
  );
}

const ReportDetail = () => {
  const { reportId, propertyId } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<any>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [items, setItems] = useState<ReportItem[]>([]);
  const [newRoom, setNewRoom] = useState('');
  const [selectedRoom, setSelectedRoom] = useState<string>('');
  const [newItem, setNewItem] = useState({
    name: '',
    condition: 'good',
    notes: '',
  });
  const [newItemImageFile, setNewItemImageFile] = useState<File | null>(null);
  const [editingItem, setEditingItem] = useState<ReportItem | null>(null);
  const [editingItemImageFile, setEditingItemImageFile] = useState<File | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [checklist, setChecklist] = useState<any>(null);
  const [conditionSummary, setConditionSummary] = useState<any>(null);
  const [media, setMedia] = useState<any[]>([]);
  const [expandedRooms, setExpandedRooms] = useState<Record<string, boolean>>({});
  const hasInitializedExpansionRef = useRef(false);
  const [roomMediaDialogOpen, setRoomMediaDialogOpen] = useState(false);
  const [selectedRoomMedia, setSelectedRoomMedia] = useState<{ roomId: string; roomName: string; media: any[] }>({ roomId: '', roomName: '', media: [] });
  const [rotatingMediaIds, setRotatingMediaIds] = useState<Set<string>>(new Set());
  const rotatingMediaIdsRef = useRef<Set<string>>(new Set());
  const mediaRotationRef = useRef<Map<string, number>>(new Map());
  const [openMedia, setOpenMedia] = useState<any | null>(null);
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [editingRoomName, setEditingRoomName] = useState<string>('');
  const [savingRoomName, setSavingRoomName] = useState(false);
  const [reportImagesOpen, setReportImagesOpen] = useState(false);
  const [coverPictureDialogOpen, setCoverPictureDialogOpen] = useState(false);
  const [savingCoverMediaId, setSavingCoverMediaId] = useState<string | null>(null);
  const [currentRoomIndex, setCurrentRoomIndex] = useState(0);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [rerunning, setRerunning] = useState(false);
  const [aiInputDialogOpen, setAiInputDialogOpen] = useState(false);
  const [aiDialogRoom, setAiDialogRoom] = useState<string | null>(null);
  const [selectedInputType, setSelectedInputType] = useState<'Images only' | 'Audio only' | 'Images + Audio'>('Images + Audio');
  const { hasElevatedRole, isClerk, isAdmin, isAgent, orgId } = useUserRole();
  const [availableTemplates, setAvailableTemplates] = useState<Array<{ id: string; name: string; type: string }>>([]);
  const [updatingTemplate, setUpdatingTemplate] = useState(false);
  const [assignTenantsOpen, setAssignTenantsOpen] = useState(false);
  const [reportTenants, setReportTenants] = useState<Array<{ id: string; email: string; name: string | null; signed_at: string | null; tenant_user_id: string | null }>>([]);
  const [aiJobs, setAiJobs] = useState<any[]>([]);
  const aiLocked = (!isAdmin && aiJobs.length > 0) || isAgent;
  const [uploadQueueItems, setUploadQueueItems] = useState<QueueItem[]>([]);

  useEffect(() => {
    const unsub = captureUploadQueue.subscribe((all) => setUploadQueueItems(all));
    return () => { unsub(); };
  }, []);

  const reportQueueItems = uploadQueueItems.filter((i) => i.reportId === reportId);
  const uploadsInFlight = reportQueueItems.filter(
    (i) => i.status === 'pending' || i.status === 'uploading'
  ).length;
  const uploadsFailed = reportQueueItems.filter((i) => i.status === 'error').length;
  const uploadsBlocked = uploadsInFlight > 0 || uploadsFailed > 0;
  const uploadBlockReason = uploadsInFlight > 0
    ? `Waiting for ${uploadsInFlight} upload${uploadsInFlight === 1 ? '' : 's'} to finish`
    : uploadsFailed > 0
      ? `${uploadsFailed} upload${uploadsFailed === 1 ? '' : 's'} failed — retry or remove them first`
      : '';
  const [baselineDialogOpen, setBaselineDialogOpen] = useState(false);
  const [baselineCandidates, setBaselineCandidates] = useState<Array<{ id: string; report_number: number | null; finalized_at: string | null; type: string }>>([]);
  const [selectedBaselineId, setSelectedBaselineId] = useState<string>('');
  const [cloningBaseline, setCloningBaseline] = useState(false);
  const [baselineLoading, setBaselineLoading] = useState(false);
  const [cachingOffline, setCachingOffline] = useState(false);
  const [offlineCachedAt, setOfflineCachedAt] = useState<number | null>(null);
  const [usingOfflineCopy, setUsingOfflineCopy] = useState(false);

  const loadReportTenants = async () => {
    if (!reportId) return;
    const { data } = await supabase
      .from('report_tenants')
      .select('id, email, name, signed_at, tenant_user_id')
      .eq('report_id', reportId)
      .order('created_at', { ascending: true });
    setReportTenants(data || []);
  };

  useEffect(() => {
    loadReportTenants();
  }, [reportId]);

  useEffect(() => {
    if (reportId) {
      loadReport();
      loadMedia();
    }
  }, [reportId]);

  useEffect(() => {
    if (!baselineDialogOpen || !report?.property_id) return;
    let cancelled = false;
    (async () => {
      setBaselineLoading(true);
      try {
        const { data, error } = await supabase
          .from('reports')
          .select('id, report_number, finalized_at, type')
          .eq('property_id', report.property_id)
          .eq('type', 'check_in')
          .not('finalized_at', 'is', null)
          .order('finalized_at', { ascending: false })
          .limit(10);
        if (cancelled) return;
        if (error) {
          console.error('Failed to load baseline candidates', error);
          toast.error(error.message ?? 'Failed to load baseline candidates');
          setBaselineCandidates([]);
        } else {
          setBaselineCandidates((data as any) || []);
        }
      } finally {
        if (!cancelled) setBaselineLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [baselineDialogOpen, report?.property_id]);

  // When the report is AI-locked for clerks, force-expand all collapsibles so
  // they can still read the full report (collapsible triggers are disabled by
  // the surrounding fieldset).
  useEffect(() => {
    if (!aiLocked) return;
    if (rooms.length === 0) return;
    setExpandedRooms(prev => {
      const next: Record<string, boolean> = { ...prev };
      for (const r of rooms) next[r.id] = true;
      return next;
    });
    setReportImagesOpen(true);
  }, [aiLocked, rooms]);

  useEffect(() => {
    if (!orgId) return;
    supabase.from('templates').select('id, name, type').eq('org_id', orgId).order('name')
      .then(({ data }) => setAvailableTemplates(data ?? []));
  }, [orgId]);

  const handleTemplateChange = async (newTemplateId: string) => {
    if (!report || newTemplateId === report.template_id) return;
    const confirmed = window.confirm(
      'Switching template will replace the existing rooms and items in this report with those from the new template. Any photos/voice notes you uploaded per room will remain in storage but may need to be reassigned. Continue?'
    );
    if (!confirmed) return;
    setUpdatingTemplate(true);
    try {
      // Fetch the template's schema
      const { data: tpl, error: tplErr } = await supabase
        .from('templates')
        .select('json_schema')
        .eq('id', newTemplateId)
        .maybeSingle();
      if (tplErr) throw tplErr;

      // Update the report's template_id first
      const { error: updErr } = await supabase
        .from('reports')
        .update({ template_id: newTemplateId })
        .eq('id', report.id);
      if (updErr) throw updErr;

      // Clear existing sections + items
      const { data: existingSections } = await supabase
        .from('report_sections')
        .select('id')
        .eq('report_id', report.id);
      const sectionIds = (existingSections ?? []).map((s: any) => s.id);
      if (sectionIds.length) {
        await supabase.from('report_items').delete().in('section_id', sectionIds);
        await supabase.from('report_sections').delete().eq('report_id', report.id);
      }

      // Seed new sections + items from template
      const schema: any = tpl?.json_schema ?? {};
      const templateRooms: any[] = Array.isArray(schema.rooms) ? schema.rooms : [];
      for (const room of templateRooms) {
        const { data: section, error: sErr } = await supabase
          .from('report_sections')
          .insert({
            report_id: report.id,
            title: room.name,
            key: `room_${room.id ?? room.name}`,
            section_order: room.order ?? 0,
          })
          .select()
          .single();
        if (sErr) throw sErr;
        if (Array.isArray(room.items) && room.items.length) {
          const itemsToInsert = room.items.map((item: any) => ({
            section_id: section.id,
            name: item.name,
            condition: 'good',
            notes: '',
          }));
          await supabase.from('report_items').insert(itemsToInsert);
        }
      }

      toast.success('Template updated and rooms refreshed');
      loadReport();
    } catch (e: any) {
      toast.error(e.message ?? 'Failed to update template');
    } finally {
      setUpdatingTemplate(false);
    }
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleRoomDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = rooms.findIndex(r => r.id === active.id);
    const newIndex = rooms.findIndex(r => r.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const reordered = arrayMove(rooms, oldIndex, newIndex).map((r, i) => ({ ...r, room_order: i }));
    setRooms(reordered);
    try {
      const results = await Promise.all(
        reordered.map(r =>
          supabase.from('report_sections').update({ section_order: r.room_order }).eq('id', r.id)
        )
      );
      const failed = results.find((res: any) => res.error);
      if (failed) throw (failed as any).error;

    } catch (err) {
      console.error('Failed to persist room order', err);
      toast.error('Failed to save room order');
      loadReport();
    }
  };

  const handleItemDragEnd = (roomId: string) => async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const roomItems = items.filter(i => i.room_id === roomId);
    const oldIndex = roomItems.findIndex(i => i.id === active.id);
    const newIndex = roomItems.findIndex(i => i.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const reorderedRoom = arrayMove(roomItems, oldIndex, newIndex);
    const otherItems = items.filter(i => i.room_id !== roomId);
    setItems([...otherItems, ...reorderedRoom]);
    try {
      await Promise.all(
        reorderedRoom.map((it, idx) =>
          supabase.from('report_items').update({ item_order: idx } as any).eq('id', it.id)
        )
      );
    } catch (err) {
      console.error('Failed to persist item order', err);
      toast.error('Failed to save item order');
      loadReport();
    }
  };

  const loadReport = async () => {
    try {
      const { data: reportData, error: reportError } = await supabase
        .from('reports')
        .select(`
          *,
          property:properties(*),
          template:templates(name, json_schema)
        `)
        .eq('id', reportId)
        .single();

      if (reportError) throw reportError;

      // Agents may only view completed reports they booked.
      if (isAgent && reportData?.workflow_state !== 'completed') {
        toast.error('This report is not available until it is marked completed.');
        navigate('/dashboard');
        return;
      }

      setReport(reportData);

      // Load report sections as "rooms" (this is what AI processing creates)
      const { data: sectionsData, error: sectionsError } = await supabase
        .from('report_sections')
        .select(`
          *,
          items:report_items(*)
        `)
        .eq('report_id', reportId)
        .order('section_order')
        .order('created_at');


      if (sectionsError) throw sectionsError;
      
      // Convert sections to room format for UI display
      const sectionsAsRooms = sectionsData?.map(section => ({
        id: section.id, // Use section ID as room ID
        name: section.title,
        room_order: section.section_order || 0,
      })) || [];
      
      setRooms(sectionsAsRooms);
      
      const allItems = sectionsData?.flatMap(s =>
        ((s.items as any[]) || [])
          .slice()
          .sort((a: any, b: any) => {
            const oa = a.item_order ?? 0;
            const ob = b.item_order ?? 0;
            if (oa !== ob) return oa - ob;
            const na = parseInt(String(a.findings_json?.item_number ?? '').replace(/\D/g, ''), 10);
            const nb = parseInt(String(b.findings_json?.item_number ?? '').replace(/\D/g, ''), 10);
            const va = isNaN(na) ? Number.MAX_SAFE_INTEGER : na;
            const vb = isNaN(nb) ? Number.MAX_SAFE_INTEGER : nb;
            return va - vb;
          })
      ).map((item: any) => ({
        ...item,
        room_id: item.section_id, // Map section_id to room_id for UI compatibility
        findings_json: item.findings_json as any
      })) || [];
      setItems(allItems);
      
      // Preserve user's expanded sections across reloads; only initialize once
      const validIds = new Set(sectionsAsRooms.map(r => r.id));
      if (!hasInitializedExpansionRef.current) {
        setExpandedRooms({});
        hasInitializedExpansionRef.current = true;
      } else {
        setExpandedRooms(prev => {
          const next: Record<string, boolean> = {};
          for (const [k, v] of Object.entries(prev)) {
            if (validIds.has(k)) next[k] = v;
          }
          return next;
        });
      }
      // Load checklist data
      const { data: checklistData } = await supabase
        .from('report_checklists')
        .select('*')
        .eq('report_id', reportId)
        .maybeSingle();
      
      setChecklist(checklistData);

      // Load condition summary
      const { data: summaryData } = await supabase
        .from('condition_summaries')
        .select('*')
        .eq('report_id', reportId)
        .maybeSingle();
      
      setConditionSummary(summaryData);
      setUsingOfflineCopy(false);
      // Auto-cache snapshot so refresh / Back / navigate-and-return works offline
      // without requiring the user to remember to tap "Save offline".
      try {
        const snap = await saveReportOffline(reportId!);
        setOfflineCachedAt(snap.cachedAt);
      } catch (e) {
        console.warn('Auto-cache offline snapshot failed', e);
      }
    } catch (error: any) {
      console.error('Error loading report:', error);
      // Try to hydrate from offline cache
      try {
        const snap = await loadReportOffline(reportId!);
        if (snap) {
          setReport(snap.report);
          const sectionsAsRooms = (snap.sections || []).map((section: any) => ({
            id: section.id,
            name: section.title,
            room_order: section.section_order || 0,
          }));
          setRooms(sectionsAsRooms);
          const allItems = (snap.sections || []).flatMap((s: any) =>
            ((s.items as any[]) || [])
              .slice()
              .sort((a: any, b: any) => (a.item_order ?? 0) - (b.item_order ?? 0))
          ).map((item: any) => ({
            ...item,
            room_id: item.section_id,
            findings_json: item.findings_json as any,
          }));
          setItems(allItems);
          setChecklist(snap.checklist);
          setConditionSummary(snap.conditionSummary);
          setOfflineCachedAt(snap.cachedAt);
          setUsingOfflineCopy(true);
          toast.message('Loaded offline copy of this report');
        } else {
          toast.error('Failed to load report');
        }
      } catch {
        toast.error('Failed to load report');
      }
    } finally {
      setLoading(false);
    }
  };

  const loadMedia = async () => {
    try {
      const { data, error } = await supabase
        .from('media')
        .select('*')
        .eq('report_id', reportId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setMedia(data || []);
    } catch (error: any) {
      console.error('Error loading media:', error);
    }
  };

  const handleDeleteMedia = async (mediaId: string) => {
    if (!confirm('Are you sure you want to delete this image?')) return;

    try {
      const { error } = await supabase
        .from('media')
        .delete()
        .eq('id', mediaId);

      if (error) throw error;
      
      toast.success('Image deleted');
      if (report?.cover_media_id === mediaId) {
        setReport((current: any) => current ? { ...current, cover_media_id: null } : current);
      }
      await loadMedia();
      
      // Refresh the room media dialog if open
      if (roomMediaDialogOpen && selectedRoomMedia.roomId) {
        const roomItems = items.filter(item => item.room_id === selectedRoomMedia.roomId);
        const itemIds = roomItems.map(item => item.id);
        const room = rooms.find(r => r.id === selectedRoomMedia.roomId);
        const roomMedia = media.filter(m =>
          mediaBelongsToRoom(m, room?.name || selectedRoomMedia.roomName, itemIds)
        );
        setSelectedRoomMedia({ 
          roomId: selectedRoomMedia.roomId, 
          roomName: selectedRoomMedia.roomName, 
          media: roomMedia.filter(m => m.id !== mediaId)
        });
      }
    } catch (error: any) {
      console.error('Error deleting media:', error);
      toast.error('Failed to delete image');
    }
  };

  const handleCoverPictureChange = async (mediaId: string | null) => {
    if (!report || aiLocked || report.status === 'finalized') return;
    const previousMediaId = report.cover_media_id ?? null;
    setSavingCoverMediaId(mediaId ?? 'automatic');
    setReport({ ...report, cover_media_id: mediaId });

    try {
      const { error } = await supabase
        .from('reports')
        .update({ cover_media_id: mediaId })
        .eq('id', report.id);
      if (error) throw error;
      toast.success(mediaId ? 'Cover picture selected' : 'Automatic cover picture restored');
      setCoverPictureDialogOpen(false);
    } catch (error: any) {
      setReport((current: any) => current ? { ...current, cover_media_id: previousMediaId } : current);
      toast.error(error.message || 'Failed to save cover picture');
    } finally {
      setSavingCoverMediaId(null);
    }
  };

  const handleRotateMedia = async (mediaItem: any) => {
    if (rotatingMediaIdsRef.current.has(mediaItem.id)) return;
    const current = mediaRotationRef.current.get(mediaItem.id) ?? mediaItem.annotations_json?.rotation ?? 0;
    const degrees = (current + 90) % 360;
    const optimisticAnnotations = { ...(mediaItem.annotations_json || {}), rotation: degrees };
    const applyOptimistic = (m: any) => m.id === mediaItem.id
      ? { ...m, annotations_json: optimisticAnnotations }
      : m;

    // Keep one authoritative local orientation so opening the image immediately
    // after rotating can never use the stale object from the previous render.
    mediaRotationRef.current.set(mediaItem.id, degrees);
    rotatingMediaIdsRef.current.add(mediaItem.id);
    setMedia(prev => prev.map(applyOptimistic));
    setSelectedRoomMedia(prev => ({ ...prev, media: prev.media.map(applyOptimistic) }));
    setOpenMedia(prev => prev?.id === mediaItem.id ? applyOptimistic(prev) : prev);
    setRotatingMediaIds(prev => new Set(prev).add(mediaItem.id));

    try {
      const { error: annotationError } = await supabase
        .from('media')
        .update({ annotations_json: optimisticAnnotations })
        .eq('id', mediaItem.id);
      if (annotationError) throw annotationError;
    } catch (error: any) {
      console.error('Error rotating media:', error);
      const restoredAnnotations = { ...(mediaItem.annotations_json || {}), rotation: current };
      const restore = (m: any) => m.id === mediaItem.id
        ? { ...m, annotations_json: restoredAnnotations }
        : m;
      mediaRotationRef.current.set(mediaItem.id, current);
      setMedia(prev => prev.map(restore));
      setSelectedRoomMedia(prev => ({ ...prev, media: prev.media.map(restore) }));
      setOpenMedia(prev => prev?.id === mediaItem.id ? restore(prev) : prev);
      toast.error('Failed to save image rotation');
    } finally {
      rotatingMediaIdsRef.current.delete(mediaItem.id);
      setRotatingMediaIds(prev => {
        const next = new Set(prev);
        next.delete(mediaItem.id);
        return next;
      });
    }
  };

  const openImage = (mediaItem: any) => {
    const rotation = mediaRotationRef.current.get(mediaItem.id) ?? mediaItem.annotations_json?.rotation ?? 0;
    setOpenMedia({
      ...mediaItem,
      annotations_json: { ...(mediaItem.annotations_json || {}), rotation },
    });
  };

  const handleAddRoom = async () => {
    if (!newRoom.trim() || !report) return;

    try {
      // Create a new report section (not a room in rooms table)
      const { error } = await supabase
        .from('report_sections')
        .insert([{
          report_id: reportId,
          key: `room_${crypto.randomUUID()}`,
          title: newRoom,
          section_order: rooms.length,
        }]);

      if (error) throw error;
      
      toast.success('Room added');
      setNewRoom('');
      loadReport();
    } catch (error: any) {
      console.error('Error adding room:', error);
      toast.error('Failed to add room');
    }
  };

  const handleAddItem = async () => {
    if (!newItem.name.trim() || !selectedRoom || !report) return;

    try {
      // selectedRoom is now actually a section ID
      const sectionId = selectedRoom;
      
      // Get room name for caption
      const room = rooms.find(r => r.id === sectionId);

      // Get the highest item number in this section for reference continuation
      const { data: existingItems } = await supabase
        .from('report_items')
        .select('findings_json')
        .eq('section_id', sectionId);
      
      let maxItemNumber = 0;
      if (existingItems) {
        for (const item of existingItems) {
          const findings = item.findings_json as any;
          const itemNumber = findings?.item_number;
          if (itemNumber) {
            const num = parseInt(itemNumber, 10);
            if (!isNaN(num) && num > maxItemNumber) {
              maxItemNumber = num;
            }
          }
        }
      }
      
      maxItemNumber++;
      const itemNumber = String(maxItemNumber).padStart(3, '0');

      // Place new item at the end of the section
      const sectionItems = items.filter(i => i.room_id === sectionId);
      const nextOrder = sectionItems.length > 0
        ? Math.max(...sectionItems.map(i => (i as any).item_order ?? 0)) + 1
        : 0;

      const { data: insertedItem, error } = await supabase
        .from('report_items')
        .insert([{
          section_id: sectionId,
          room_id: null,
          name: newItem.name,
          condition: null as any,
          notes: newItem.notes,
          item_order: nextOrder,
          findings_json: {
            item_number: itemNumber,
            description: newItem.notes
          }
        } as any])
        .select()
        .single();

      if (error) throw error;

      // Upload image if provided
      if (newItemImageFile && insertedItem) {
        console.log('Uploading image for item:', insertedItem.id);
        // Compress image before storage upload
        const compressedFile = await compressImage(newItemImageFile, { maxWidth: 1920, maxHeight: 1920, quality: 0.8 });
        const fileName = `${reportId}/${insertedItem.id}_${Date.now()}.jpg`;

        const { error: uploadError } = await supabase.storage
          .from('property-images')
          .upload(fileName, compressedFile);

        if (uploadError) {
          console.error('Storage upload error:', uploadError);
          toast.error('Failed to upload image: ' + uploadError.message);
        } else {
          console.log('Image uploaded to storage, creating media record');
          const { data: { publicUrl } } = supabase.storage
            .from('property-images')
            .getPublicUrl(fileName);

          // Create media record linked to item with room name in caption
          const { error: mediaError } = await supabase
            .from('media')
            .insert({
              report_id: reportId,
              item_id: insertedItem.id,
              url: publicUrl,
              type: 'image',
              caption: `${room?.name || 'Room'} - ${newItem.name}`
            });
          
          if (mediaError) {
            console.error('Media insert error:', mediaError);
            toast.error('Failed to save image record: ' + mediaError.message);
          } else {
            console.log('Media record created successfully');
          }
        }
      }

      toast.success('Item added');
      setNewItem({ name: '', condition: 'good', notes: '' });
      setNewItemImageFile(null);
      await loadMedia();
      loadReport();
    } catch (error: any) {
      console.error('Error adding item:', error);
      toast.error('Failed to add item');
    }
  };

  const handleEditItem = (item: ReportItem) => {
    setEditingItem({ ...item });
    setEditDialogOpen(true);
  };


  const handleImageUpload = async (file: File, isEditing: boolean = false) => {
    try {
      setUploadingImage(true);
      
      if (isEditing) {
        setEditingItemImageFile(file);
      } else {
        setNewItemImageFile(file);
      }
      
      toast.success('Image selected');
    } catch (error) {
      toast.error('Failed to select image');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleUpdateItem = async () => {
    if (!editingItem) return;

    try {
      // Get room name for caption
      const room = rooms.find(r => r.id === editingItem.room_id);
      
      const existingFindings = (editingItem.findings_json || {}) as any;
      const mergedFindings = {
        ...existingFindings,
        description: editingItem.notes,
      };

      const { error } = await supabase
        .from('report_items')
        .update({
          name: editingItem.name,
          condition: null as any,
          notes: editingItem.notes,
          findings_json: mergedFindings as any,
        })
        .eq('id', editingItem.id);


      if (error) throw error;

      // Upload new image if provided
      if (editingItemImageFile) {
        // Compress image before storage upload
        const compressedFile = await compressImage(editingItemImageFile, { maxWidth: 1920, maxHeight: 1920, quality: 0.8 });
        const fileName = `${reportId}/${editingItem.id}_${Date.now()}.jpg`;

        const { error: uploadError } = await supabase.storage
          .from('property-images')
          .upload(fileName, compressedFile);

        if (!uploadError) {
          const { data: { publicUrl } } = supabase.storage
            .from('property-images')
            .getPublicUrl(fileName);

          // Delete old media for this item if exists
          await supabase
            .from('media')
            .delete()
            .eq('item_id', editingItem.id)
            .eq('type', 'image');

          // Create new media record with room name in caption
          await supabase
            .from('media')
            .insert({
              report_id: reportId,
              item_id: editingItem.id,
              url: publicUrl,
              type: 'image',
              caption: `${room?.name || 'Room'} - ${editingItem.name}`
            });
        }
      }
      
      toast.success('Item updated');
      setEditDialogOpen(false);
      setEditingItem(null);
      setEditingItemImageFile(null);
      await loadMedia();
      loadReport();
    } catch (error: any) {
      console.error('Error updating item:', error);
      toast.error('Failed to update item');
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!confirm('Are you sure you want to delete this item?')) return;

    try {
      const { error } = await supabase
        .from('report_items')
        .delete()
        .eq('id', itemId);

      if (error) throw error;
      
      toast.success('Item deleted');
      loadReport();
    } catch (error: any) {
      console.error('Error deleting item:', error);
      toast.error('Failed to delete item');
    }
  };

  const handleRenameRoom = async (sectionId: string) => {
    const newName = editingRoomName.trim();
    if (!newName) { toast.error('Room name cannot be empty'); return; }
    const current = rooms.find(r => r.id === sectionId);
    if (current && current.name === newName) { setEditingRoomId(null); return; }
    setSavingRoomName(true);
    try {
      const { error } = await supabase.from('report_sections').update({ title: newName }).eq('id', sectionId);
      if (error) throw error;
      setRooms(prev => prev.map(r => r.id === sectionId ? { ...r, name: newName } : r));
      if (current) {
        const oldName = normalizeRoomName(current.name);
        setMedia(prev => prev.map(mediaItem =>
          normalizeRoomName(mediaItem.room_name) === oldName
            ? { ...mediaItem, room_name: newName }
            : mediaItem
        ));
      }
      toast.success('Room renamed');
      setEditingRoomId(null);
    } catch (err: any) {
      console.error('Failed to rename room', err);
      toast.error('Failed to rename room: ' + (err.message || 'unknown error'));
    } finally {
      setSavingRoomName(false);
    }
  };

  const handleDeleteRoom = async (sectionId: string) => {
    const roomItems = items.filter(item => item.room_id === sectionId);
    const confirmMessage = roomItems.length > 0
      ? `This room contains ${roomItems.length} item(s). Are you sure you want to delete this room and all its items?`
      : 'Are you sure you want to delete this room?';
    
    if (!confirm(confirmMessage)) return;

    try {
      // Delete the report section (this will cascade delete all items)
      const { error } = await supabase
        .from('report_sections')
        .delete()
        .eq('id', sectionId);

      if (error) throw error;
      
      toast.success('Room deleted successfully');
      loadReport();
    } catch (error: any) {
      console.error('Error deleting room:', error);
      toast.error('Failed to delete room');
    }
  };

  const handleDeleteReport = async () => {
    try {
      const { error } = await supabase
        .from('reports')
        .delete()
        .eq('id', reportId);

      if (error) throw error;

      toast.success('Report deleted successfully');
      navigate(`/properties/${report.property_id}`);
    } catch (error: any) {
      console.error('Error deleting report:', error);
      toast.error(error.message || 'Failed to delete report');
    }
  };

  const handleRerunAI = async (overrideInputType?: 'Images only' | 'Audio only' | 'Images + Audio', scopeRooms?: string[]) => {
    if (!report || !reportId) return;
    // Never start a run while captures are still on their way to the server.
    const liveQueue = captureUploadQueue
      .getItems()
      .filter((i) => i.reportId === reportId && i.status !== 'done');
    if (liveQueue.length > 0) {
      const inFlight = liveQueue.filter((i) => i.status !== 'error').length;
      toast.error(inFlight > 0
        ? `Wait for ${inFlight} upload${inFlight === 1 ? '' : 's'} to finish before running the AI.`
        : 'Some uploads failed. Retry or remove them before running the AI.');
      return;
    }
    const chosenInputType = overrideInputType ?? selectedInputType;
    
    try {
      setRerunning(true);
      
      // Get org info and webhook URL
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');
      
      const { data: profile } = await supabase
        .from('profiles')
        .select('org_id')
        .eq('id', user.id)
        .single();
      
      if (!profile?.org_id) throw new Error('No organization found');
      
      const isTechnical = report.type === 'technical_machinery';
      
      const { data: org } = await supabase
        .from('org_safe_view')
        .select('n8n_webhook_url, n8n_technical_webhook_url')
        .eq('id', profile.org_id)
        .single();
      
      const activeWebhookUrl = isTechnical ? org?.n8n_technical_webhook_url : org?.n8n_webhook_url;
      
      if (!activeWebhookUrl) {
        toast.error(isTechnical 
          ? 'Technical Machinery webhook not configured. Go to Settings → Organization.'
          : 'Webhook not configured. Go to Settings → Organization.');
        return;
      }
      
      // Re-read media straight from the database so a run always uses the
      // complete, freshly-uploaded set rather than possibly stale page state.
      const roomNameOf = (m: any) => m.room_name || m.caption?.split(' - ')[0] || 'General';
      const { data: freshMedia, error: freshMediaError } = await supabase
        .from('media')
        .select('*')
        .eq('report_id', reportId);
      if (freshMediaError) throw freshMediaError;
      const allMedia = (freshMedia ?? media).filter((m: any) => m.type === 'image' || m.type === 'audio');
      const reportMedia = allMedia.filter(m => {
        if (scopeRooms && !scopeRooms.includes(roomNameOf(m))) return false;
        if (chosenInputType === 'Images only') return m.type === 'image';
        if (chosenInputType === 'Audio only') return m.type === 'audio';
        return true;
      });
      
      if (reportMedia.length === 0) {
        toast.error(scopeRooms
          ? `No ${chosenInputType.toLowerCase()} media found for ${scopeRooms.join(', ')}.`
          : `No ${chosenInputType.toLowerCase()} media found. Upload files first.`);
        return;
      }

      // Group media by room_name — only these rooms are sent and rebuilt
      const roomGroups: Record<string, typeof reportMedia> = {};
      for (const m of reportMedia) {
        const roomName = roomNameOf(m);
        if (!roomGroups[roomName]) roomGroups[roomName] = [];
        roomGroups[roomName].push(m);
      }
      const roomsInScope = Object.keys(roomGroups);
      
      // Increment version only for a full-report run
      const isFullRun = !scopeRooms;
      const newVersion = isFullRun ? (report.version || 1) + 1 : (report.version || 1);
      if (isFullRun) {
        await supabase
          .from('reports')
          .update({ version: newVersion })
          .eq('id', reportId);
      }

      // Build template payload BEFORE clearing sections, using a fresh DB read
      // (in-memory state can be stale on re-runs after we wipe sections).
      const { data: freshSections } = await supabase
        .from('report_sections')
        .select('id, title, section_order, items:report_items(name)')
        .eq('report_id', reportId)
        .order('section_order');

      let templateRooms: { name: string; items: string[] }[] = (freshSections ?? [])
        .map((s: any) => ({
          name: s.title ?? '',
          items: (s.items ?? []).map((it: any) => it.name).filter(Boolean),
        }))
        .filter((r) => r.name);

      // Fallback: if the report has no sections (e.g. previous AI run wiped them
      // and callback hasn't repopulated yet), seed the template payload from
      // the linked template's json_schema.
      if (templateRooms.length === 0) {
        const tplFromReport: any = (report as any)?.template;
        const schema: any = tplFromReport?.json_schema ?? {};
        const schemaRooms: any[] = Array.isArray(schema.rooms) ? schema.rooms : [];
        templateRooms = schemaRooms
          .map((r: any) => ({
            name: r?.name ?? '',
            items: Array.isArray(r?.items)
              ? r.items.map((it: any) => it?.name).filter(Boolean)
              : [],
          }))
          .filter((r) => r.name);
      }

      // Only describe the rooms actually being sent
      const scopedTemplateRooms = templateRooms.filter((r) => roomsInScope.includes(r.name));

      const templatePayload = {
        name: (report as any)?.template?.name ?? null,
        rooms: scopedTemplateRooms.length > 0 ? scopedTemplateRooms : templateRooms.filter(() => false),
      };

      // NOTHING is deleted here. Existing rooms/items stay exactly as they are
      // until n8n returns content for a room — the callback swaps that room's
      // items in one step. A run that never reaches n8n can no longer wipe data.
      
      
      // Create processing job
      const { data: job, error: jobError } = await supabase
        .from('ai_processing_jobs')
        .insert({
          report_id: reportId,
          org_id: profile.org_id,
          status: 'processing',
          file_count: reportMedia.length,
          room_count: Object.keys(roomGroups).length,
          scope_rooms: scopeRooms ? roomsInScope : null
        })
        .select()
        .single();
      
      if (jobError || !job) throw new Error('Failed to create processing job');
      
      // Download media files and build FormData
      const formData = new FormData();
      formData.append('job_id', job.id);
      
      formData.append('input_type', chosenInputType);
      formData.append('room_count', String(Object.keys(roomGroups).length));
      
      const callbackUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/n8n-callback`;
      formData.append('callback_url', callbackUrl);

      formData.append('template', JSON.stringify(templatePayload));
      console.log(
        `n8n template payload: ${templateRooms.length} rooms,`,
        `first room items: ${templateRooms[0]?.items.length ?? 0}`
      );

      let roomNum = 1;
      for (const [roomName, roomMedia] of Object.entries(roomGroups)) {
        formData.append(`room${roomNum}_name`, roomName);
        
        const roomImages = roomMedia.filter(m => m.type === 'image');
        const roomAudio = roomMedia.filter(m => m.type === 'audio');
        
        formData.append(`room${roomNum}_image_count`, String(roomImages.length));
        formData.append(`room${roomNum}_audio_count`, String(roomAudio.length));
        
        // Download and attach images — re-encode to guaranteed JPEG so n8n
        // never receives a part whose extension/mime/bytes disagree.
        for (let i = 0; i < roomImages.length; i++) {
          const baseName = `room${roomNum}_image${i + 1}`;
          try {
            const blob = await fetchWithRetry(roomImages[i].url);
            const jpeg = await toJpegFile(blob, baseName);
            formData.append(baseName, jpeg);
          } catch (err) {
            console.error('Failed to download/encode image:', roomImages[i].url, err);
            throw new Error(`Failed to attach image for ${roomName}`);
          }
        }
        
        // Download and attach audio with derived ext + mime
        for (let i = 0; i < roomAudio.length; i++) {
          try {
            const blob = await fetchWithRetry(roomAudio[i].url);
            const { ext: aExt, mime: aMime } = audioInfo(blob);
            const fileName = `room${roomNum}_audio${i + 1}.${aExt}`;
            formData.append(`room${roomNum}_audio${i + 1}`, new File([blob], fileName, { type: aMime }));
          } catch (err) {
            console.error('Failed to download audio:', roomAudio[i].url, err);
          }
        }
        
        roomNum++;
      }
      
      console.log('n8n FormData fields:', Array.from(formData.keys()).join(', '));
      console.log('n8n template payload:', JSON.stringify(templatePayload));
      // Fire and forget to n8n
      fetch(activeWebhookUrl, {
        method: 'POST',
        body: formData,
      }).then(async (response) => {
        if (!response.ok) {
          const text = await response.text();
          console.error('n8n error:', text);
          await supabase
            .from('ai_processing_jobs')
            .update({ status: 'failed', error_message: `n8n returned ${response.status}` })
            .eq('id', job.id);
        }
      }).catch(error => {
        console.error('n8n request failed:', error);
        supabase
          .from('ai_processing_jobs')
          .update({ status: 'failed', error_message: error.message })
          .eq('id', job.id);
      });
      
      // Move workflow back to in_progress so admin owns the AI generation step
      await supabase
        .from('reports')
        .update({ workflow_state: 'in_progress' })
        .eq('id', reportId);

      toast.success(isFullRun
        ? `Running AI on ${roomsInScope.length} room(s) as Version ${newVersion}. You'll be notified when complete.`
        : `Running AI for ${roomsInScope.join(', ')}. You'll be notified when complete.`);
      setReport({ ...report, version: newVersion, workflow_state: 'in_progress' });
      loadReport();
    } catch (error: any) {
      console.error('Re-run error:', error);
      toast.error(error.message || 'Failed to re-run AI processing');
    } finally {
      setRerunning(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>Loading report...</p>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>Report not found</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="container mx-auto px-4 py-4 flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
          <Input 
            value={report.type}
            readOnly={aiLocked}
            onChange={(e) => { if (!aiLocked) setReport({ ...report, type: e.target.value }); }}
            onBlur={async () => {
              if (aiLocked) return;
              try {
                await supabase
                  .from('reports')
                  .update({ type: report.type })
                  .eq('id', reportId);
                toast.success('Report name updated');
              } catch (error) {
                toast.error('Failed to update report name');
              }
            }}
            className="text-2xl font-bold w-full sm:max-w-md min-w-0 border-none shadow-none focus-visible:ring-0 px-0"
          />
          <div className="flex gap-2 items-center flex-wrap w-full sm:w-auto">
            {report.version > 1 && (
              <span className="text-sm font-medium text-muted-foreground bg-muted px-2 py-1 rounded">
                v{report.version}
              </span>
            )}
            {report.baseline_report_id && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/reports/${report.id}/compare`)}
                className="gap-1"
              >
                <ImageIcon className="h-4 w-4" />
                Compare photos
              </Button>
            )}
            {report.type === 'check_out' && !report.baseline_report_id && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setBaselineDialogOpen(true)}
                className="gap-1"
              >
                <ImageIcon className="h-4 w-4" />
                Set baseline Check-In
              </Button>
            )}
            {isClerk && !isAdmin && report.workflow_state !== 'review' && report.workflow_state !== 'completed' && (
              <Button
                onClick={async () => {
                  try {
                    const { error } = await supabase.from('reports').update({ workflow_state: 'review' }).eq('id', reportId);
                    if (error) throw error;
                    toast.success('Submitted for review');
                    loadReport();
                  } catch (e: any) { toast.error(e.message ?? 'Failed'); }
                }}
              >
                <CheckCircle className="h-4 w-4 mr-2" />
                Submit for Review
              </Button>
            )}
            {isAdmin && report.workflow_state === 'review' && (
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    const { error } = await supabase.from('reports').update({ workflow_state: 'in_progress' }).eq('id', reportId);
                    if (error) throw error;
                    toast.success('Sent back to clerk');
                    loadReport();
                  } catch (e: any) { toast.error(e.message ?? 'Failed'); }
                }}
              >
                Send back to clerk
              </Button>
            )}
            {isAdmin && media.length > 0 && report.type !== 'check_out' && (report.status === 'draft' || report.workflow_state === 'review') && (
              <div className="flex flex-col items-start gap-1">
                <Button 
                  variant="outline"
                  onClick={() => setAiInputDialogOpen(true)}
                  disabled={rerunning || uploadsBlocked}
                  title={uploadsBlocked ? uploadBlockReason : undefined}
                >
                  {rerunning ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4 mr-2" />
                  )}
                  Run AI Report
                </Button>
                {uploadsBlocked && (
                  <p className="text-xs text-muted-foreground">{uploadBlockReason}</p>
                )}
              </div>
            )}
            {isAdmin && report.status === 'draft' && (
              <Button onClick={() => setAssignTenantsOpen(true)}>
                <CheckCircle className="h-4 w-4 mr-2" />
                Complete Report
              </Button>
            )}
            {report.status === 'awaiting_signature' && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2 px-3 py-2 bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-200 rounded-md text-sm font-medium">
                  <CheckCircle className="h-4 w-4" />
                  Awaiting Signature ({reportTenants.filter(t => t.signed_at).length}/{reportTenants.length})
                </div>
                {isAdmin && (
                  <Button variant="ghost" size="sm" onClick={() => setAssignTenantsOpen(true)}>
                    Manage signers
                  </Button>
                )}
              </div>
            )}
            {report.status === 'finalized' && (
              <>
                <div className="flex items-center gap-2 px-3 py-2 bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-200 rounded-md text-sm font-medium">
                  <CheckCircle className="h-4 w-4" />
                  Completed & Signed
                </div>
                {isAdmin && (
                  <Button
                    variant="outline"
                    onClick={async () => {
                      if (!confirm('Reopen this finalized report for editing?\n\nFurther changes will be highlighted as amendments (bold, different font) in the PDF and stay visible forever, even after re-finalizing.\n\nExisting tenant signatures will NOT be cleared automatically.')) return;
                      const { error } = await supabase.rpc('start_report_amendment' as any, { _report_id: reportId } as any);
                      if (error) { toast.error('Failed to start amendment: ' + error.message); return; }
                      toast.success('Report reopened for amending');
                      loadReport();
                    }}
                  >
                    <Pencil className="h-4 w-4 mr-2" />
                    Amend report
                  </Button>
                )}
              </>
            )}
            {report.status === 'amending' && (
              <>
                <div className="flex items-center gap-2 px-3 py-2 bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-200 rounded-md text-sm font-medium">
                  <Pencil className="h-4 w-4" />
                  Amending
                </div>
                {isAdmin && (
                  <Button
                    onClick={async () => {
                      if (!confirm('Re-finalize this report? Edits made during this amendment cycle will stay marked in the PDF.')) return;
                      const { error } = await supabase.rpc('refinalize_report' as any, { _report_id: reportId } as any);
                      if (error) { toast.error('Failed to re-finalize: ' + error.message); return; }
                      toast.success('Report re-finalized');
                      loadReport();
                    }}
                  >
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Re-finalize report
                  </Button>
                )}
              </>
            )}
            {!aiLocked && isAdmin && (
              <ReportExport 
                reportId={report.id} 
                reportName={`${report.type}-${report.property?.address_line1}`}
                templateId={report.template_id}
              />
            )}
            {hasElevatedRole && (
              <Button 
                variant="outline" 
                onClick={() => setDeleteDialogOpen(true)}
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete
              </Button>
            )}
            {(isClerk || isAdmin) && reportId && (
              <Button
                variant="outline"
                disabled={cachingOffline}
                onClick={async () => {
                  if (cachingOffline) return;
                  if (offlineCachedAt) {
                    if (!confirm('Refresh the offline copy of this report?')) return;
                  }
                  setCachingOffline(true);
                  try {
                    const snap = await saveReportOffline(reportId);
                    setOfflineCachedAt(snap.cachedAt);
                    toast.success('Report saved for offline use');
                  } catch (e: any) {
                    toast.error(e.message || 'Failed to save for offline');
                  } finally {
                    setCachingOffline(false);
                  }
                }}
                title={
                  offlineCachedAt
                    ? `Last cached ${new Date(offlineCachedAt).toLocaleString()}`
                    : 'Save this report on the device for offline use'
                }
              >
                {cachingOffline ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : offlineCachedAt ? (
                  <CloudOff className="h-4 w-4 mr-2" />
                ) : (
                  <Download className="h-4 w-4 mr-2" />
                )}
                {offlineCachedAt ? 'Offline ready' : 'Download for offline'}
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() =>
                isClerk && !isAdmin
                  ? navigate('/my-schedule')
                  : navigate(`/properties/${report.property_id}`)
              }
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              {isClerk && !isAdmin ? 'Back to Schedule' : 'Back to Property'}
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-4xl">
        {usingOfflineCopy && (
          <div className="mb-4 flex items-center gap-2 p-3 rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-900/20 text-amber-900 dark:text-amber-200 text-sm">
            <CloudOff className="h-4 w-4 shrink-0" />
            <span>
              You're viewing an offline copy of this report{offlineCachedAt ? ` (cached ${new Date(offlineCachedAt).toLocaleString()})` : ''}. Captured photos and voice notes will upload automatically when you're back online.
            </span>
          </div>
        )}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>
              {report.property?.address_line1}, {report.property?.city}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-muted-foreground">Status:</span>
                <p className="font-medium capitalize">{report.status}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Created:</span>
                <p className="font-medium">{new Date(report.created_at).toLocaleDateString()}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Template:</span>
                {report.status !== 'finalized' && isAdmin ? (
                  <Select
                    value={report.template_id ?? ''}
                    onValueChange={handleTemplateChange}
                    disabled={updatingTemplate || aiLocked}
                  >
                    <SelectTrigger className="h-8 mt-1">
                      <SelectValue placeholder="Select template" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableTemplates.map(t => (
                        <SelectItem key={t.id} value={t.id}>{t.name} ({t.type})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <p className="font-medium">{report.template?.name ?? '—'}</p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <AIProcessingStatus reportId={reportId!} onCompleted={loadReport} canDeleteJobs={isAdmin} onJobsChange={setAiJobs} />

        {aiLocked && (
          <div className="mb-6 rounded-md border border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-900/20 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
            {isAgent ? (
              <><strong>Read-only view.</strong> As an agent, you can view this completed report but cannot make any changes.</>
            ) : (
              <><strong>AI processing is in progress for this report.</strong> Editing is disabled until an administrator returns the report to you.</>
            )}
          </div>
        )}

        <fieldset disabled={aiLocked} className={`m-0 p-0 border-0 min-w-0 ${aiLocked ? 'opacity-90' : ''}`}>
        {reportTenants.length > 0 && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="text-base">Tenant Signatures</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {reportTenants.map((t) => (
                  <div key={t.id} className="flex items-center justify-between text-sm">
                    <div>
                      <div className="font-medium">{t.name || t.email}</div>
                      <div className="text-xs text-muted-foreground">{t.email}</div>
                    </div>
                    {t.signed_at ? (
                      <span className="text-xs px-2 py-1 rounded bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-200">
                        Signed {new Date(t.signed_at).toLocaleDateString()}
                      </span>
                    ) : (
                      <span className="text-xs px-2 py-1 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
                        Awaiting signature
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {report?.property_id && (
          <AssignReportTenantsDialog
            open={assignTenantsOpen}
            onOpenChange={setAssignTenantsOpen}
            reportId={reportId!}
            propertyId={report.property_id}
            onAssigned={() => { loadReport(); loadReportTenants(); }}
          />
        )}

        {/* Cover picture selection for the first image holder in the PDF. */}
        {(() => {
          const reportPictures = media.filter(m => m.type === 'image' && m.annotations_json?.source !== 'baseline');
          const selectedCover = reportPictures.find(m => m.id === report.cover_media_id);
          const automaticCover = reportPictures.find(m => !m.item_id && m.url) || reportPictures.find(m => m.url);
          const coverPicture = selectedCover || automaticCover;
          const coverEditable = !aiLocked && report.status !== 'finalized';

          return (
            <Card className="mb-6">
              <CardHeader>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <ImageIcon className="h-5 w-5" />
                      Cover Picture
                    </CardTitle>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Used in the first image holder on page one of the PDF.
                    </p>
                  </div>
                  {coverEditable && reportPictures.length > 0 && (
                    <Button variant="outline" size="sm" onClick={() => setCoverPictureDialogOpen(true)}>
                      Choose picture
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {coverPicture ? (
                  <div className="flex items-center gap-4">
                    <Button
                      type="button"
                      variant="outline"
                      className="relative h-24 w-32 shrink-0 overflow-hidden rounded border bg-muted"
                      onClick={() => openImage(coverPicture)}
                      aria-label="Open cover picture"
                    >
                      <img
                        src={coverPicture.url}
                        alt={coverPicture.caption || 'Selected cover picture'}
                        className="h-full w-full object-cover transition-transform"
                        style={{ transform: `rotate(${coverPicture.annotations_json?.rotation || 0}deg)` }}
                      />
                    </Button>
                    <div className="min-w-0">
                      <p className="font-medium">{selectedCover ? 'Selected picture' : 'Automatic picture'}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {coverPicture.caption || coverPicture.room_name || 'Report image'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Upload a report image before choosing a cover picture.</p>
                )}
              </CardContent>
            </Card>
          );
        })()}

        {/* Images Overview Section - Collapsible with room navigation */}
        <Card className="mb-6">
          <Collapsible open={reportImagesOpen} onOpenChange={setReportImagesOpen}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CollapsibleTrigger asChild>
                  <Button variant="ghost" className="flex items-center gap-2 p-0 hover:bg-transparent">
                    {reportImagesOpen ? <ChevronDown className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
                    <CardTitle className="flex items-center gap-2">
                      <ImageIcon className="h-5 w-5" />
                      Report Images ({media.filter(m => m.type === 'image').length})
                    </CardTitle>
                  </Button>
                </CollapsibleTrigger>
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.multiple = true;
                    input.accept = 'image/*';
                    input.onchange = async (e: any) => {
                      const files = Array.from(e.target.files || []) as File[];
                      if (files.length === 0) return;
                      
                      try {
                        toast.loading('Uploading images...');
                        for (const rawFile of files) {
                          // Compress image before upload to keep files small for PDF generation
                          const file = rawFile.type.startsWith('image/')
                            ? await compressImage(rawFile, { maxWidth: 1920, maxHeight: 1920, quality: 0.8 })
                            : rawFile;
                          const fileName = `${reportId}/manual_${Date.now()}_${file.name}`;
                          const { error: uploadError } = await supabase.storage
                            .from('property-images')
                            .upload(fileName, file);

                          if (!uploadError) {
                            const { data: { publicUrl } } = supabase.storage
                              .from('property-images')
                              .getPublicUrl(fileName);

                            await supabase.from('media').insert({
                              report_id: reportId,
                              url: publicUrl,
                              type: 'image',
                              caption: file.name
                            });
                          }
                        }
                        toast.success('Images uploaded successfully');
                        await loadMedia();
                      } catch (error) {
                        toast.error('Failed to upload images');
                      }
                    };
                    input.click();
                  }}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Upload Images
                </Button>
              </div>
            </CardHeader>
            <CollapsibleContent>
              {media.filter(m => m.type === 'image').length > 0 && rooms.length > 0 && (
                <CardContent>
                  {(() => {
                    // Get images for current room
                    const currentRoom = rooms[currentRoomIndex];
                    if (!currentRoom) return null;
                    
                    const roomItems = items.filter(item => item.room_id === currentRoom.id);
                    const itemIds = roomItems.map(item => item.id);
                    const roomImages = media.filter(m =>
                      m.type === 'image' &&
                      m.annotations_json?.source !== 'baseline' &&
                      mediaBelongsToRoom(m, currentRoom.name, itemIds)
                    );
                    
                    return (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <h3 className="font-semibold">{currentRoom.name}</h3>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setCurrentRoomIndex(Math.max(0, currentRoomIndex - 1))}
                              disabled={currentRoomIndex === 0}
                            >
                              Previous
                            </Button>
                            <span className="text-sm text-muted-foreground">
                              Room {currentRoomIndex + 1} of {rooms.length}
                            </span>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setCurrentRoomIndex(Math.min(rooms.length - 1, currentRoomIndex + 1))}
                              disabled={currentRoomIndex === rooms.length - 1}
                            >
                              Next
                            </Button>
                          </div>
                        </div>
                        {roomImages.length === 0 ? (
                          <p className="text-sm text-muted-foreground italic text-center py-4">
                            No images for this room yet
                          </p>
                        ) : (
                          <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
                            {roomImages.map((item) => (
                              <div key={item.id} className="relative aspect-square rounded-lg overflow-hidden bg-muted group">
                                <img
                                  src={item.url}
                                  alt={item.caption || 'Report image'}
                                  className="w-full h-full object-cover cursor-pointer hover:opacity-80 transition-transform"
                                  style={{ transform: `rotate(${item.annotations_json?.rotation || 0}deg)` }}
                                  onClick={() => openImage(item)}
                                />
                                 <Button
                                   variant="secondary"
                                   size="sm"
                                   className="absolute top-1 left-1 h-6 w-6 p-0 opacity-80 group-hover:opacity-100 transition-opacity"
                                   title="Rotate image"
                                   disabled={rotatingMediaIds.has(item.id)}
                                   onClick={(e) => { e.stopPropagation(); handleRotateMedia(item); }}
                                 >
                                   <RotateCw className="h-3 w-3" />
                                 </Button>
                                <Button
                                  variant="destructive"
                                  size="sm"
                                  className="absolute top-1 right-1 h-6 w-6 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                                   onClick={() => handleDeleteMedia(item.id)}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                                {item.caption && (
                                  <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-xs p-1 truncate">
                                    {item.caption}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </CardContent>
              )}
            </CollapsibleContent>
          </Collapsible>
        </Card>

        {/* Tenancy Information */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Tenancy Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="tenancy_start_date">Tenancy Start Date</Label>
                <Input
                  id="tenancy_start_date"
                  type="date"
                  value={report.tenancy_start_date || ''}
                  onChange={(e) => setReport({ ...report, tenancy_start_date: e.target.value })}
                  onBlur={async () => {
                    try {
                      await supabase
                        .from('reports')
                        .update({ tenancy_start_date: report.tenancy_start_date })
                        .eq('id', reportId);
                      toast.success('Tenancy start date updated');
                    } catch (error) {
                      toast.error('Failed to update date');
                    }
                  }}
                />
              </div>
              <div>
                <Label htmlFor="tenancy_end_date">Tenancy End Date</Label>
                <Input
                  id="tenancy_end_date"
                  type="date"
                  value={report.tenancy_end_date || ''}
                  onChange={(e) => setReport({ ...report, tenancy_end_date: e.target.value })}
                  onBlur={async () => {
                    try {
                      await supabase
                        .from('reports')
                        .update({ tenancy_end_date: report.tenancy_end_date })
                        .eq('id', reportId);
                      toast.success('Tenancy end date updated');
                    } catch (error) {
                      toast.error('Failed to update date');
                    }
                  }}
                />
              </div>
            </div>
            <div>
              <Label htmlFor="occupants_count">Number of Occupants</Label>
              <Input
                id="occupants_count"
                type="number"
                min="0"
                placeholder="Number of occupants"
                value={report.occupants_count || ''}
                onChange={(e) => setReport({ ...report, occupants_count: e.target.value })}
                onBlur={async () => {
                  try {
                    await supabase
                      .from('reports')
                      .update({ occupants_count: report.occupants_count ? parseInt(report.occupants_count) : null })
                      .eq('id', reportId);
                    toast.success('Occupants count updated');
                  } catch (error) {
                    toast.error('Failed to update occupants count');
                  }
                }}
              />
            </div>
          </CardContent>
        </Card>

        {/* Inspection Checklist */}
        <InspectionChecklistEditor
          reportId={reportId!}
          checklist={checklist}
          setChecklist={setChecklist}
          readOnly={aiLocked || report.status === 'finalized'}
        />


        {/* Condition Summary */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Overall Condition Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Overall Condition</Label>
              <Select
                value={conditionSummary?.overall_condition || ''}
                onValueChange={async (value) => {
                  setConditionSummary({ ...conditionSummary, overall_condition: value });
                  try {
                    if (conditionSummary?.id) {
                      await supabase.from('condition_summaries').update({ overall_condition: value }).eq('id', conditionSummary.id);
                    } else {
                      const { data } = await supabase.from('condition_summaries').insert({ report_id: reportId, overall_condition: value }).select().single();
                      setConditionSummary(data);
                    }
                    toast.success('Updated');
                  } catch (error) {
                    toast.error('Failed to update');
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select overall condition" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="excellent">Excellent</SelectItem>
                  <SelectItem value="good">Good</SelectItem>
                  <SelectItem value="fair">Fair</SelectItem>
                  <SelectItem value="poor">Poor</SelectItem>
                  <SelectItem value="very_poor">Very Poor</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>General Notes</Label>
              <Textarea
                placeholder="Overall property condition notes..."
                value={conditionSummary?.general_notes || ''}
                onChange={(e) => setConditionSummary({ ...conditionSummary, general_notes: e.target.value })}
                onBlur={async () => {
                  try {
                    if (conditionSummary?.id) {
                      await supabase.from('condition_summaries').update({ general_notes: conditionSummary.general_notes }).eq('id', conditionSummary.id);
                      toast.success('Updated');
                    }
                  } catch (error) {
                    toast.error('Failed to update');
                  }
                }}
                rows={3}
              />
            </div>
            <div>
              <Label>Maintenance Required</Label>
              <Textarea
                placeholder="List any maintenance or repairs needed..."
                value={conditionSummary?.maintenance_required || ''}
                onChange={(e) => setConditionSummary({ ...conditionSummary, maintenance_required: e.target.value })}
                onBlur={async () => {
                  try {
                    if (conditionSummary?.id) {
                      await supabase.from('condition_summaries').update({ maintenance_required: conditionSummary.maintenance_required }).eq('id', conditionSummary.id);
                      toast.success('Updated');
                    }
                  } catch (error) {
                    toast.error('Failed to update');
                  }
                }}
                rows={3}
              />
            </div>
          </CardContent>
        </Card>

        {/* Rooms and Items - Combined View */}
        <Card className="mb-6">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Rooms & Items</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            {/* Add New Room */}
            <div className="flex gap-2 mb-6">
              <Input
                placeholder="Room name (e.g., Living Room)"
                value={newRoom}
                onChange={(e) => setNewRoom(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddRoom();
                }}
              />
              <Button 
                onClick={handleAddRoom}
                disabled={!newRoom.trim()}
              >
                <Plus className="h-4 w-4 mr-1" />
                Add Room
              </Button>
            </div>

            {/* Room List with Items */}
            {rooms.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                No rooms added yet. Add a room to start your inspection.
              </p>
            ) : (
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleRoomDragEnd}>
                <SortableContext items={rooms.map(r => r.id)} strategy={verticalListSortingStrategy}>
                  <div className="space-y-4">
                    {rooms.map((room) => {
                      const roomItems = items.filter(item => item.room_id === room.id);
                      const isExpanded = expandedRooms[room.id] ?? false;

                      const itemIds = roomItems.map(item => item.id);
                      const roomMedia = media.filter(m =>
                        m.annotations_json?.source !== 'baseline' &&
                        mediaBelongsToRoom(m, room.name, itemIds)
                      );
                      const roomImages = roomMedia.filter(m => m.type === 'image');
                      const roomAudio = roomMedia.filter(m => m.type === 'audio');

                      return (
                        <SortableWrapper key={room.id} id={room.id} enabled={isAdmin}>
                          {({ attributes: roomAttrs, listeners: roomListeners }) => (
                            <Card className="border-2">
                              <Collapsible open={isExpanded} onOpenChange={(open) => setExpandedRooms(prev => ({ ...prev, [room.id]: open }))}>
                                <CardHeader className="pb-3">
                                  <div className="flex items-start justify-between gap-2 flex-wrap">
                                    <div className="flex items-center gap-1 min-w-0 basis-full sm:basis-auto sm:flex-1">
                                      {isAdmin && (
                                        <button
                                          type="button"
                                          {...roomAttrs}
                                          {...roomListeners}
                                          className="cursor-grab active:cursor-grabbing p-1 text-muted-foreground hover:text-foreground shrink-0"
                                          aria-label="Drag to reorder room"
                                        >
                                          <GripVertical className="h-5 w-5" />
                                        </button>
                                      )}
                                      <CollapsibleTrigger asChild>
                                        <Button variant="ghost" className="flex items-center gap-2 p-0 hover:bg-transparent min-w-0 flex-1 justify-start">
                                          {isExpanded ? <ChevronDown className="h-5 w-5 shrink-0" /> : <ChevronRight className="h-5 w-5 shrink-0" />}
                                          {editingRoomId === room.id ? (
                                            <Input
                                              autoFocus
                                              value={editingRoomName}
                                              disabled={savingRoomName}
                                              onClick={(e) => e.stopPropagation()}
                                              onPointerDown={(e) => e.stopPropagation()}
                                              onChange={(e) => setEditingRoomName(e.target.value)}
                                              onKeyDown={(e) => {
                                                e.stopPropagation();
                                                if (e.key === 'Enter') { e.preventDefault(); handleRenameRoom(room.id); }
                                                if (e.key === 'Escape') { e.preventDefault(); setEditingRoomId(null); }
                                              }}
                                              onBlur={() => { if (!savingRoomName) handleRenameRoom(room.id); }}
                                              className="h-8 text-base font-semibold"
                                            />
                                          ) : (
                                            <CardTitle className="text-lg truncate min-w-0 flex-1">{room.name}</CardTitle>
                                          )}
                                          <span className="text-sm text-muted-foreground shrink-0">
                                            ({roomItems.length})
                                          </span>
                                        </Button>
                                      </CollapsibleTrigger>
                                       {!aiLocked && editingRoomId !== room.id && (
                                         <Button
                                           variant="ghost"
                                           size="sm"
                                           className="shrink-0 h-8 w-8 p-0"
                                           onClick={(e) => {
                                             e.stopPropagation();
                                             setEditingRoomId(room.id);
                                             setEditingRoomName(room.name);
                                           }}
                                           aria-label="Rename room"
                                         >
                                           <Pencil className="h-4 w-4" />
                                         </Button>
                                       )}
                                       {isAdmin && !aiLocked && editingRoomId !== room.id && report.type !== 'check_out' && (
                                         <Button
                                           variant="ghost"
                                           size="sm"
                                           className="shrink-0 h-8 w-8 p-0"
                                           disabled={rerunning || uploadsBlocked || roomMedia.length === 0}
                                           onClick={(e) => {
                                             e.stopPropagation();
                                             setAiDialogRoom(room.name);
                                             setAiInputDialogOpen(true);
                                           }}
                                           aria-label="Run AI for this room"
                                           title={uploadsBlocked ? uploadBlockReason : 'Run AI for this room'}
                                         >
                                           <Sparkles className="h-4 w-4" />
                                         </Button>
                                       )}
                                     </div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                          setSelectedRoomMedia({ roomId: room.id, roomName: room.name, media: roomImages });
                                          setRoomMediaDialogOpen(true);
                                        }}
                                      >
                                        <ImageIcon className="h-4 w-4 mr-1" />
                                        {roomImages.length}
                                      </Button>
                                      {roomAudio.length > 0 && (
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          onClick={() => {
                                            setSelectedRoomMedia({ roomId: room.id, roomName: room.name, media: roomAudio });
                                            setRoomMediaDialogOpen(true);
                                          }}
                                        >
                                          <Music className="h-4 w-4 mr-1" />
                                          {roomAudio.length}
                                        </Button>
                                      )}
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => handleDeleteRoom(room.id)}
                                      >
                                        <Trash2 className="h-4 w-4 text-destructive" />
                                      </Button>
                                    </div>
                                  </div>
                                </CardHeader>
                                <CollapsibleContent>
                                  <CardContent>
                                    <RoomMediaCapture
                                      reportId={reportId!}
                                      roomName={room.name}
                                      onUploaded={loadMedia}
                                    />
                                    {roomItems.length === 0 ? (
                                      <p className="text-sm text-muted-foreground italic">
                                        No items added to this room yet.
                                      </p>
                                    ) : (
                                      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleItemDragEnd(room.id)}>
                                        <SortableContext items={roomItems.map(i => i.id)} strategy={verticalListSortingStrategy}>
                                          <div className="space-y-2">
                                            {roomItems.map((item) => {
                                              const itemNumber = item.findings_json?.item_number;
                                              const conditionText = item.findings_json?.condition_text || item.condition;
                                              const itemMedia = media.filter(m => m.item_id === item.id && m.type === 'image' && m.annotations_json?.source !== 'baseline');
                                              const description = item.notes || item.findings_json?.description || '';

                                              return (
                                                <SortableWrapper key={item.id} id={item.id} enabled={isAdmin}>
                                                  {({ attributes: itemAttrs, listeners: itemListeners }) => (
                                                    <div className="flex justify-between items-start p-3 border rounded-lg bg-card">
                                                      <div className="flex gap-2 flex-1">
                                                        {isAdmin && (
                                                          <button
                                                            type="button"
                                                            {...itemAttrs}
                                                            {...itemListeners}
                                                            className="cursor-grab active:cursor-grabbing p-1 text-muted-foreground hover:text-foreground self-start"
                                                            aria-label="Drag to reorder item"
                                                          >
                                                            <GripVertical className="h-4 w-4" />
                                                          </button>
                                                        )}
                                                        {itemMedia.length > 0 && (
                                                          <img
                                                            src={itemMedia[0].url}
                                                            alt={item.name}
                                                            className="w-16 h-16 object-cover rounded cursor-pointer hover:opacity-80 transition-opacity"
                                                            onClick={() => window.open(itemMedia[0].url, '_blank')}
                                                          />
                                                        )}
                                                        <div className="flex-1">
                                                          <div className="flex items-baseline gap-2">
                                                            {itemNumber && (
                                                              <span className="text-xs font-mono text-muted-foreground">#{itemNumber}</span>
                                                            )}
                                                            <p className="font-medium">{item.name}</p>
                                                          </div>
                                                          {description && (
                                                            <div className="text-sm mt-1 text-muted-foreground">
                                                              <strong className="font-semibold text-foreground">Description:</strong>{' '}
                                                              {isFieldAmended(item, 'notes') ? (
                                                                <>
                                                                  <span className="ml-1 inline-block text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200 align-middle">Amended</span>
                                                                  <AmendedDiff
                                                                    className="mt-1 block"
                                                                    original={item.amendment_baseline_json?.notes ?? ''}
                                                                    current={description}
                                                                  />
                                                                </>
                                                              ) : (
                                                                <span>{description}</span>
                                                              )}
                                                            </div>
                                                          )}
                                                          <div className="text-sm text-muted-foreground mt-1">
                                                            <strong className="font-semibold text-foreground">Condition:</strong>{' '}
                                                            {(isFieldAmended(item, 'condition') || isFieldAmended(item, 'condition_text')) ? (
                                                              <>
                                                                <span className="ml-1 inline-block text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200 align-middle">Amended</span>
                                                                <AmendedDiff
                                                                  className="mt-1 block"
                                                                  original={item.amendment_baseline_json?.condition_text ?? item.amendment_baseline_json?.condition ?? ''}
                                                                  current={conditionText}
                                                                />
                                                              </>
                                                            ) : (
                                                              <span>{conditionText}</span>
                                                            )}
                                                          </div>
                                                          {report?.type === 'check_out' && item.change_status === 'unchanged' && (
                                                            <p className="text-xs mt-1 inline-block px-2 py-0.5 rounded bg-muted text-muted-foreground">
                                                              Unchanged from Check-In
                                                            </p>
                                                          )}
                                                          {report?.type === 'check_out' && item.change_status === 'changed' && (
                                                            <div className="text-sm mt-1 text-foreground">
                                                              <strong className="font-semibold">Changed from Check-In:</strong>{' '}
                                                              {isFieldAmended(item, 'change_statement') ? (
                                                                <>
                                                                  <span className="ml-1 inline-block text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200 align-middle">Amended</span>
                                                                  <AmendedDiff
                                                                    className="mt-1 block"
                                                                    original={item.amendment_baseline_json?.change_statement ?? ''}
                                                                    current={item.change_statement || ''}
                                                                  />
                                                                </>
                                                              ) : (
                                                                <span className="text-muted-foreground">{item.change_statement || '(no statement)'}</span>
                                                              )}
                                                            </div>
                                                          )}
                                                          {itemMedia.length > 1 && (
                                                            <p className="text-xs text-muted-foreground mt-1">+{itemMedia.length - 1} more image(s)</p>
                                                          )}
                                                        </div>
                                                      </div>
                                                      <div className="flex gap-2">
                                                        <Button
                                                          variant="ghost"
                                                          size="sm"
                                                          onClick={() => handleEditItem(item)}
                                                        >
                                                          <Pencil className="h-4 w-4" />
                                                        </Button>
                                                        <Button
                                                          variant="ghost"
                                                          size="sm"
                                                          onClick={() => handleDeleteItem(item.id)}
                                                        >
                                                          <Trash2 className="h-4 w-4 text-destructive" />
                                                        </Button>
                                                      </div>
                                                    </div>
                                                  )}
                                                </SortableWrapper>
                                              );
                                            })}
                                          </div>
                                        </SortableContext>
                                      </DndContext>
                                    )}
                                  </CardContent>
                                </CollapsibleContent>
                              </Collapsible>
                            </Card>
                          )}
                        </SortableWrapper>
                      );
                    })}
                  </div>
                </SortableContext>
              </DndContext>
            )}
          </CardContent>
        </Card>

        {/* Add Items */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Add New Item</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Room</Label>
              <Select value={selectedRoom} onValueChange={setSelectedRoom}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a room" />
                </SelectTrigger>
                <SelectContent>
                  {rooms.map((room) => (
                    <SelectItem key={room.id} value={room.id}>
                      {room.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Item Name</Label>
              <Input
                placeholder="e.g., Sofa, Coffee Table"
                value={newItem.name}
                onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
              />
            </div>

            <div>
              <Label>Notes</Label>
              <Textarea
                placeholder="Additional details about the item condition..."
                value={newItem.notes}
                onChange={(e) => setNewItem({ ...newItem, notes: e.target.value })}
                rows={3}
              />
            </div>
              <div>
                <Label>Image</Label>
                <Input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleImageUpload(file, false);
                  }}
                  disabled={uploadingImage}
                />
                {newItemImageFile && (
                  <p className="text-sm text-muted-foreground mt-2">
                    {newItemImageFile.name} selected
                  </p>
                )}
              </div>
            <Button onClick={handleAddItem} className="w-full">
              <Plus className="h-4 w-4 mr-1" />
              Add Item
            </Button>
          </CardContent>
        </Card>

        </fieldset>
      </main>

      {/* Room-specific Media Dialog */}
      <Dialog open={coverPictureDialogOpen} onOpenChange={setCoverPictureDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Choose Cover Picture</DialogTitle>
            <DialogDescription>Select an existing report image for the first page of the PDF.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end">
            <Button
              variant="outline"
              size="sm"
              disabled={savingCoverMediaId !== null}
              onClick={() => handleCoverPictureChange(null)}
            >
              Use automatic picture
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {media
              .filter(item => item.type === 'image' && item.annotations_json?.source !== 'baseline')
              .map(item => {
                const selected = report?.cover_media_id === item.id;
                return (
                  <Button
                    key={item.id}
                    type="button"
                    variant="outline"
                    disabled={savingCoverMediaId !== null}
                    onClick={() => handleCoverPictureChange(item.id)}
                    className={`relative h-auto aspect-square overflow-hidden rounded border-2 bg-muted p-0 text-left transition-colors ${selected ? 'border-primary ring-2 ring-primary/30' : 'border-border hover:border-primary/60'}`}
                    aria-label={`Use ${item.caption || item.room_name || 'report image'} as cover picture`}
                  >
                    <img
                      src={item.url}
                      alt={item.caption || 'Report image'}
                      className="h-full w-full object-cover transition-transform"
                      style={{ transform: `rotate(${item.annotations_json?.rotation || 0}deg)` }}
                    />
                    {selected && (
                      <span className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <CheckCircle className="h-4 w-4" />
                      </span>
                    )}
                    <span className="absolute inset-x-0 bottom-0 truncate bg-background/85 px-2 py-1 text-xs">
                      {item.room_name || item.caption || 'Report image'}
                    </span>
                  </Button>
                );
              })}
          </div>
        </DialogContent>
      </Dialog>

      {/* Room-specific Media Dialog */}
      <Dialog open={roomMediaDialogOpen} onOpenChange={setRoomMediaDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selectedRoomMedia.roomName} - Images</DialogTitle>
            <DialogDescription>
              {selectedRoomMedia.media.length} {selectedRoomMedia.media[0]?.type === 'image' ? 'image(s)' : 'audio file(s)'} for this room
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {selectedRoomMedia.media.map((item) => (
              <div key={item.id} className="space-y-2">
                <div className="relative aspect-square rounded-lg overflow-hidden bg-muted group">
                  {item.type === 'image' ? (
                    <>
                      <img
                        src={item.url}
                        alt={item.caption || 'Room media'}
                        className="w-full h-full object-cover cursor-pointer hover:opacity-80 transition-transform"
                        style={{ transform: `rotate(${item.annotations_json?.rotation || 0}deg)` }}
                        onClick={() => openImage(item)}
                      />
                       <Button
                         variant="secondary"
                         size="sm"
                         className="absolute top-2 left-2 h-8 w-8 p-0 opacity-80 group-hover:opacity-100 transition-opacity"
                         title="Rotate image"
                         disabled={rotatingMediaIds.has(item.id)}
                         onClick={(e) => { e.stopPropagation(); handleRotateMedia(item); }}
                       >
                         <RotateCw className="h-4 w-4" />
                       </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={() => handleDeleteMedia(item.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-2">
                      <Music className="h-8 w-8 text-muted-foreground mb-2" />
                      <audio controls className="w-full">
                        <source src={item.url} />
                      </audio>
                      <Button
                        variant="destructive"
                        size="sm"
                        className="mt-2"
                        onClick={() => handleDeleteMedia(item.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
                {item.caption && (
                  <p className="text-sm text-muted-foreground">{item.caption}</p>
                )}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Full-size image viewer keeps the saved orientation visible immediately. */}
      <Dialog open={Boolean(openMedia)} onOpenChange={(open) => !open && setOpenMedia(null)}>
        <DialogContent className="max-w-6xl p-3">
          <DialogHeader className="sr-only">
            <DialogTitle>{openMedia?.caption || 'Report image'}</DialogTitle>
            <DialogDescription>Full-size report image</DialogDescription>
          </DialogHeader>
          {openMedia && (
            <div className="flex h-[75vh] w-full items-center justify-center overflow-hidden bg-muted">
              <img
                src={openMedia.url}
                alt={openMedia.caption || 'Report image'}
                className="max-h-full max-w-full object-contain transition-transform"
                style={{ transform: `rotate(${openMedia.annotations_json?.rotation || 0}deg)` }}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Item Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Item</DialogTitle>
            <DialogDescription>
              Update the details of this inventory item
            </DialogDescription>
          </DialogHeader>
          {editingItem && (
            <div className="space-y-4">
              <div>
                <Label>Item Name</Label>
                <Input
                  value={editingItem.name}
                  onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                />
              </div>

              <div>
                <Label>Condition Statement</Label>
                <Textarea
                  value={(editingItem.findings_json as any)?.condition_text ?? ''}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      findings_json: {
                        ...((editingItem.findings_json as any) || {}),
                        condition_text: e.target.value,
                      },
                    })
                  }
                  rows={2}
                  placeholder="Descriptive condition (e.g. Lightly worn, minor scratches on the lower edge)"
                />
              </div>
              <div>
                <Label>Description</Label>
                <Textarea
                  value={editingItem.notes ?? ''}
                  onChange={(e) => setEditingItem({ ...editingItem, notes: e.target.value })}
                  rows={3}
                />
              </div>
              <div>
                <Label>Image</Label>
                <Input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleImageUpload(file, true);
                  }}
                  disabled={uploadingImage}
                />
                {editingItemImageFile && (
                  <p className="text-sm text-muted-foreground mt-2">
                    {editingItemImageFile.name} selected
                  </p>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-4">
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => {
                    setEditDialogOpen(false);
                    setEditingItem(null);
                    setEditingItemImageFile(null);
                  }}
                >
                  Cancel
                </Button>
                <Button onClick={handleUpdateItem}>
                  Update Item
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the report
              and all associated data including sections, items, and media.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteReport}>
              Delete Report
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={aiInputDialogOpen} onOpenChange={(open) => { setAiInputDialogOpen(open); if (!open) setAiDialogRoom(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{aiDialogRoom ? `Run AI for ${aiDialogRoom}` : 'Run AI Report'}</DialogTitle>
            <DialogDescription>
              {aiDialogRoom
                ? 'Only this room will be regenerated. Every other room stays as it is.'
                : 'Choose what to send to the AI. Rooms without matching media are left untouched.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {(['Images only', 'Audio only', 'Images + Audio'] as const).map(opt => (
              <label key={opt} className="flex items-center gap-2 p-3 border rounded-md cursor-pointer hover:bg-muted">
                <input
                  type="radio"
                  name="ai-input-type"
                  value={opt}
                  checked={selectedInputType === opt}
                  onChange={() => setSelectedInputType(opt)}
                />
                <span>{opt}</span>
              </label>
            ))}
          </div>
          {(() => {
            const roomNameOf = (m: any) => m.room_name || m.caption?.split(' - ')[0] || 'General';
            const matches = (m: any) => {
              if (selectedInputType === 'Images only') return m.type === 'image';
              if (selectedInputType === 'Audio only') return m.type === 'audio';
              return m.type === 'image' || m.type === 'audio';
            };
            const candidates = aiDialogRoom ? [aiDialogRoom] : rooms.map(r => r.name);
            const included = candidates.filter(name => media.some(m => roomNameOf(m) === name && matches(m)));
            const skipped = candidates.filter(name => !included.includes(name));
            return (
              <div className="text-sm space-y-1 rounded-md border p-3">
                <p><span className="font-medium">Will be sent:</span> {included.length > 0 ? included.join(', ') : 'nothing — no matching media'}</p>
                {skipped.length > 0 && (
                  <p className="text-muted-foreground"><span className="font-medium">Left unchanged:</span> {skipped.join(', ')}</p>
                )}
              </div>
            );
          })()}
          {uploadsBlocked && (
            <p className="text-sm text-destructive">{uploadBlockReason}</p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => { setAiInputDialogOpen(false); setAiDialogRoom(null); }}>Cancel</Button>
            <Button
              onClick={() => {
                const scope = aiDialogRoom ? [aiDialogRoom] : undefined;
                setAiInputDialogOpen(false);
                setAiDialogRoom(null);
                handleRerunAI(selectedInputType, scope);
              }}
              disabled={rerunning || uploadsBlocked}
            >
              {rerunning ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Sparkles className="h-4 w-4 mr-2" />}
              Run
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={baselineDialogOpen} onOpenChange={setBaselineDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Set baseline Check-In</DialogTitle>
            <DialogDescription>
              Pre-fill this Check-Out from a finalized Check-In report. Existing rooms and items on this report will be replaced.
            </DialogDescription>
          </DialogHeader>
          {baselineLoading ? (
            <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading Check-In reports…
            </div>
          ) : baselineCandidates.length === 0 ? (
            <p className="text-sm text-muted-foreground py-2">
              No finalized Check-In reports found for this property.
            </p>
          ) : (
            <Select value={selectedBaselineId} onValueChange={setSelectedBaselineId}>
              <SelectTrigger><SelectValue placeholder="Select baseline" /></SelectTrigger>
              <SelectContent>
                {baselineCandidates.map(b => (
                  <SelectItem key={b.id} value={b.id}>
                    #{b.report_number ?? '—'} · {b.type} · {b.finalized_at ? new Date(b.finalized_at).toLocaleDateString() : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setBaselineDialogOpen(false)}>Cancel</Button>
            <Button
              disabled={!selectedBaselineId || cloningBaseline}
              onClick={async () => {
                if (!selectedBaselineId || !reportId) return;
                setCloningBaseline(true);
                try {
                  const { error: cloneErr } = await supabase.rpc('clone_report_from_baseline' as any, {
                    _new_report_id: reportId,
                    _baseline_report_id: selectedBaselineId,
                  });
                  if (cloneErr) throw cloneErr;
                  const { error: updErr } = await supabase
                    .from('reports')
                    .update({ baseline_report_id: selectedBaselineId } as any)
                    .eq('id', reportId);
                  if (updErr) throw updErr;
                  toast.success('Baseline applied — classifying photos in background');
                  setBaselineDialogOpen(false);
                  setSelectedBaselineId('');
                  loadReport();
                  // Fire-and-forget auto-classification of baseline + check-out photos
                  supabase.functions.invoke('classify-room-photos', {
                    body: { report_id: reportId },
                  }).catch((err) => console.error('Auto-classify after baseline failed', err));
                } catch (e: any) {
                  toast.error(e.message ?? 'Failed to apply baseline');
                } finally {
                  setCloningBaseline(false);
                }
              }}
            >
              {cloningBaseline ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Apply baseline
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ReportDetail;
