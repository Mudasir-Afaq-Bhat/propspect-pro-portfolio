import { set, del, entries } from "idb-keyval";
import { createOfflineStore } from "./offlineDb";
import { supabase } from '@/integrations/supabase/client';
import { compressImage } from './imageCompression';
import { reachability } from './reachability';

export type QueueItemStatus = 'pending' | 'uploading' | 'done' | 'error';

export interface QueueItem {
  id: string;
  reportId: string;
  roomName: string;
  blob: Blob;
  contentType: string;
  fileExt: string;
  mediaType: 'image' | 'audio';
  thumbUrl: string;
  status: QueueItemStatus;
  error?: string;
  createdAt: number;
}

type Listener = (items: QueueItem[]) => void;

interface PersistedItem {
  id: string;
  reportId: string;
  roomName: string;
  blob: Blob;
  contentType: string;
  fileExt: string;
  mediaType: 'image' | 'audio';
  createdAt: number;
}

const MAX_CONCURRENT = 3;
const queueStore = createOfflineStore("upload-queue");

class CaptureUploadQueue {
  private items: QueueItem[] = [];
  private listeners = new Set<Listener>();
  private active = 0;
  private hydrated = false;

  constructor() {
    if (typeof window !== "undefined") {
      void this.hydrate();
      window.addEventListener("online", () => this.pump());
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) this.pump();
      });
      reachability.subscribe((r) => { if (r) this.pump(); });
    }
  }

  private backoffTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private retryCounts = new Map<string, number>();

  private async hydrate() {
    try {
      const all = await entries(queueStore);
      for (const [k, v] of all) {
        if (typeof k !== "string") continue;
        const p = v as PersistedItem;
        if (!p?.blob) continue;
        this.items.push({
          id: p.id,
          reportId: p.reportId,
          roomName: p.roomName,
          blob: p.blob,
          contentType: p.contentType,
          fileExt: p.fileExt,
          mediaType: p.mediaType,
          thumbUrl: p.mediaType === "image" ? URL.createObjectURL(p.blob) : "",
          status: "pending",
          createdAt: p.createdAt,
        });
      }
    } catch (e) {
      console.warn("Failed to hydrate offline queue", e);
    } finally {
      this.hydrated = true;
      this.emit();
      this.pump();
    }
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    fn(this.items);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    const snapshot = [...this.items];
    this.listeners.forEach((l) => l(snapshot));
  }

  getItems(reportId?: string, roomName?: string) {
    if (!reportId) return this.items;
    return this.items.filter(
      (i) => i.reportId === reportId && (!roomName || i.roomName === roomName),
    );
  }

  enqueue(
    reportId: string,
    roomName: string,
    blob: Blob,
    opts?: { mediaType?: 'image' | 'audio'; fileExt?: string; contentType?: string },
  ) {
    const mediaType = opts?.mediaType ?? 'image';
    const contentType = opts?.contentType ?? blob.type ?? (mediaType === 'image' ? 'image/jpeg' : 'audio/webm');
    const fileExt = opts?.fileExt ?? (mediaType === 'image' ? 'jpg' : 'webm');
    const item: QueueItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      reportId,
      roomName,
      blob,
      contentType,
      fileExt,
      mediaType,
      thumbUrl: mediaType === 'image' ? URL.createObjectURL(blob) : '',
      status: 'pending',
      createdAt: Date.now(),
    };
    this.items.push(item);
    void this.persist(item);
    this.emit();
    this.pump();
    return item.id;
  }

  private async persist(item: QueueItem) {
    try {
      const payload: PersistedItem = {
        id: item.id,
        reportId: item.reportId,
        roomName: item.roomName,
        blob: item.blob,
        contentType: item.contentType,
        fileExt: item.fileExt,
        mediaType: item.mediaType,
        createdAt: item.createdAt,
      };
      await set(item.id, payload, queueStore);
    } catch (e) {
      console.warn("Failed to persist queue item", e);
    }
  }

  private async unpersist(id: string) {
    try { await del(id, queueStore); } catch {}
  }

  retry(id: string) {
    const item = this.items.find((i) => i.id === id);
    if (!item || item.status !== 'error') return;
    item.status = 'pending';
    item.error = undefined;
    this.emit();
    this.pump();
  }

  remove(id: string) {
    const idx = this.items.findIndex((i) => i.id === id);
    if (idx === -1) return;
    if (this.items[idx].thumbUrl) URL.revokeObjectURL(this.items[idx].thumbUrl);
    this.items.splice(idx, 1);
    void this.unpersist(id);
    this.emit();
  }

  clearDone(reportId?: string, roomName?: string) {
    const toRemove = this.items.filter((i) => {
      const match =
        (!reportId || i.reportId === reportId) &&
        (!roomName || i.roomName === roomName);
      return match && i.status === 'done';
    });
    this.items = this.items.filter((i) => !toRemove.includes(i));
    toRemove.forEach((i) => {
      if (i.thumbUrl) URL.revokeObjectURL(i.thumbUrl);
      void this.unpersist(i.id);
    });
    this.emit();
  }

  private pump() {
    if (!this.hydrated) return;
    if (!reachability.isReachable()) return;
    while (this.active < MAX_CONCURRENT) {
      const next = this.items.find((i) => i.status === 'pending');
      if (!next) return;
      this.active++;
      next.status = 'uploading';
      this.emit();
      this.upload(next).finally(() => {
        this.active--;
        this.emit();
        this.pump();
      });
    }
  }

  private isTransientError(err: any): boolean {
    if (!reachability.isReachable()) return true;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
    const msg = String(err?.message || err || '').toLowerCase();
    if (
      msg.includes('failed to fetch') ||
      msg.includes('network') ||
      msg.includes('load failed') ||
      msg.includes('networkerror') ||
      msg.includes('timeout') ||
      msg.includes('aborted') ||
      err?.name === 'TypeError' ||
      err?.name === 'AbortError'
    ) return true;
    const status = err?.status ?? err?.statusCode;
    if (typeof status === 'number') {
      if (status >= 500) return true;
      if (status === 408 || status === 429) return true;
    }
    return false;
  }

  private scheduleRetry(item: QueueItem) {
    const prev = this.backoffTimers.get(item.id);
    if (prev) clearTimeout(prev);
    const n = (this.retryCounts.get(item.id) || 0) + 1;
    this.retryCounts.set(item.id, n);
    // 1s, 4s, 15s, 60s, capped at 60s
    const delay = Math.min(60_000, Math.round(1000 * Math.pow(4, Math.min(n - 1, 3))));
    const t = setTimeout(() => {
      this.backoffTimers.delete(item.id);
      if (item.status === 'pending') this.pump();
    }, delay);
    this.backoffTimers.set(item.id, t);
  }

  private async upload(item: QueueItem) {
    try {
      let uploadBlob: Blob = item.blob;
      if (item.mediaType === 'image') {
        const sourceFile = new File([item.blob], 'capture.jpg', {
          type: item.blob.type || 'image/jpeg',
        });
        uploadBlob = await compressImage(sourceFile, {
          maxWidth: 1920,
          maxHeight: 1920,
          quality: 0.8,
        });
      }
      const safeRoom = item.roomName.replace(/[^a-zA-Z0-9]/g, '_');
      const fileName = `${item.reportId}/${safeRoom}_${Date.now()}_${item.id}.${item.fileExt}`;
      const { error: upErr } = await supabase.storage
        .from('property-images')
        .upload(fileName, uploadBlob, { upsert: true, contentType: item.contentType });
      if (upErr) throw upErr;
      const {
        data: { publicUrl },
      } = supabase.storage.from('property-images').getPublicUrl(fileName);
      const { error: mErr } = await supabase.from('media').insert({
        report_id: item.reportId,
        url: publicUrl,
        type: item.mediaType,
        caption: `${item.roomName} - ${item.mediaType === 'image' ? 'Image' : 'Audio'}`,
        room_name: item.roomName,
      });
      if (mErr) throw mErr;
      item.status = 'done';
      this.retryCounts.delete(item.id);
      void this.unpersist(item.id);
    } catch (e: any) {
      if (this.isTransientError(e)) {
        // Stay pending; retry with exponential backoff
        item.status = 'pending';
        // Trigger a connectivity recheck so reachability can flip if needed
        void reachability.recheck(true);
        this.scheduleRetry(item);
      } else {
        item.status = 'error';
        item.error = e?.message || 'Upload failed';
        this.retryCounts.delete(item.id);
      }
    }
  }
}

export const captureUploadQueue = new CaptureUploadQueue();
