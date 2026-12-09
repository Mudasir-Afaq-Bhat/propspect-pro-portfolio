import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Camera, Mic, Square, Loader2, Upload, Zap, Images, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { audioInfo } from '@/utils/mediaUpload';
import { RapidCameraCapture } from './RapidCameraCapture';
import { captureUploadQueue, type QueueItem } from '@/utils/captureUploadQueue';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';

interface RoomMediaCaptureProps {
  reportId: string;
  roomName: string;
  onUploaded?: () => void;
}

export function RoomMediaCapture({ reportId, roomName, onUploaded }: RoomMediaCaptureProps) {
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const [rapidOpen, setRapidOpen] = useState(false);
  const [queueItems, setQueueItems] = useState<QueueItem[]>([]);
  const supportsCamera = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

  useEffect(() => {
    const unsub = captureUploadQueue.subscribe((all) => {
      setQueueItems(all.filter((i) => i.reportId === reportId && i.roomName === roomName));
    });
    return () => { unsub(); };
  }, [reportId, roomName]);

  const queuedCount = queueItems.filter((i) => i.status === 'pending' || i.status === 'uploading').length;
  const failedCount = queueItems.filter((i) => i.status === 'error').length;

  // When background queue finishes (no items pending), refresh parent
  const prevActiveRef = useRef(0);
  useEffect(() => {
    if (prevActiveRef.current > 0 && queuedCount === 0) {
      onUploaded?.();
      // Tidy completed items so the chip disappears
      captureUploadQueue.clearDone(reportId, roomName);
    }
    prevActiveRef.current = queuedCount;
  }, [queuedCount, onUploaded, reportId, roomName]);

  const handlePhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        captureUploadQueue.enqueue(reportId, roomName, file, {
          mediaType: 'image',
          fileExt: 'jpg',
          contentType: 'image/jpeg',
        });
      }
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      toast.success(
        offline
          ? `${files.length} photo(s) queued for ${roomName} — will upload when online`
          : `${files.length} photo(s) added to ${roomName}`
      );
    } catch (e: any) {
      toast.error(e.message || 'Failed to queue photos');
    } finally {
      setUploading(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleAudioFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const { ext, mime } = audioInfo(file);
        const blob = file.type ? file : new Blob([file], { type: mime });
        captureUploadQueue.enqueue(reportId, roomName, blob, {
          mediaType: 'audio',
          fileExt: ext,
          contentType: blob.type || mime,
        });
      }
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      toast.success(
        offline
          ? `${files.length} audio file(s) queued — will upload when online`
          : `${files.length} audio file(s) added to ${roomName}`
      );
    } catch (e: any) {
      toast.error(e.message || 'Failed to queue audio');
    } finally {
      setUploading(false);
      if (audioInputRef.current) audioInputRef.current.value = '';
    }
  };

  const pickAudioMime = (): { mime: string; ext: string } => {
    const candidates: Array<{ mime: string; ext: string }> = [
      { mime: 'audio/webm;codecs=opus', ext: 'webm' },
      { mime: 'audio/webm', ext: 'webm' },
      { mime: 'audio/mp4;codecs=mp4a.40.2', ext: 'm4a' },
      { mime: 'audio/mp4', ext: 'm4a' },
      { mime: 'audio/aac', ext: 'm4a' },
      { mime: 'audio/ogg;codecs=opus', ext: 'ogg' },
      { mime: 'audio/ogg', ext: 'ogg' },
    ];
    for (const c of candidates) {
      // @ts-ignore
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(c.mime)) return c;
    }
    return { mime: '', ext: 'webm' };
  };

  const startRecording = async () => {
    try {
      if (typeof MediaRecorder === 'undefined') {
        toast.error('Audio recording is not supported in this browser');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const { mime, ext } = pickAudioMime();
      const mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onerror = (e: any) => {
        console.error('MediaRecorder error', e);
        toast.error('Recording error');
      };
      mr.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const actualType = mr.mimeType || mime || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: actualType });
        chunksRef.current = [];
        if (blob.size === 0) {
          toast.error('No audio captured. Please try again and speak after the indicator turns red.');
          return;
        }
        setUploading(true);
        try {
          const finalExt = actualType.includes('mp4') || actualType.includes('aac')
            ? 'm4a'
            : actualType.includes('ogg')
            ? 'ogg'
            : actualType.includes('wav')
            ? 'wav'
            : actualType.includes('mpeg')
            ? 'mp3'
            : ext;
          captureUploadQueue.enqueue(reportId, roomName, blob, {
            mediaType: 'audio',
            fileExt: finalExt,
            contentType: actualType,
          });
          const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
          toast.success(offline
            ? `Voice note queued for ${roomName} — will upload when online`
            : `Voice note saved for ${roomName}`);
        } catch (e: any) {
          toast.error(e.message || 'Failed to save voice note');
        } finally {
          setUploading(false);
        }
      };
      // Request data periodically so we always have chunks even on short clips
      mr.start(250);
      mediaRecorderRef.current = mr;
      setRecording(true);
    } catch (e: any) {
      console.error('startRecording failed', e);
      toast.error(e?.message || 'Microphone access denied');
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  return (
    <div className="flex flex-wrap gap-2 items-center p-3 mb-3 border border-dashed rounded-lg bg-muted/30">
      <span className="text-sm text-muted-foreground mr-2">Add to this room:</span>
      {supportsCamera && (
        <Button
          size="sm"
          variant="default"
          onClick={() => setRapidOpen(true)}
          disabled={recording}
        >
          <Zap className="h-4 w-4 mr-1" />
          Rapid Capture
        </Button>
      )}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => handlePhotos(e.target.files)}
      />
      <Button
        size="sm"
        variant="outline"
        onClick={() => photoInputRef.current?.click()}
        disabled={uploading || recording}
        title="Pick multiple photos from your gallery in one go"
      >
        {uploading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Camera className="h-4 w-4 mr-1" />}
        Add Photos
      </Button>
      {!recording ? (
        <Button size="sm" variant="outline" onClick={startRecording} disabled={uploading}>
          <Mic className="h-4 w-4 mr-1" />
          Record Voice Note
        </Button>
      ) : (
        <Button size="sm" variant="destructive" onClick={stopRecording}>
          <Square className="h-4 w-4 mr-1" />
          Stop Recording
        </Button>
      )}
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*"
        multiple
        className="hidden"
        onChange={(e) => handleAudioFiles(e.target.files)}
      />
      <Button
        size="sm"
        variant="outline"
        onClick={() => audioInputRef.current?.click()}
        disabled={uploading || recording}
      >
        <Upload className="h-4 w-4 mr-1" />
        Upload Audio
      </Button>
      {recording && <span className="text-sm text-destructive animate-pulse">● Recording…</span>}
      {(queuedCount > 0 || failedCount > 0) && (
        <span className="ml-auto text-xs text-muted-foreground flex items-center gap-1">
          {queuedCount > 0 && <Loader2 className="h-3 w-3 animate-spin" />}
          {queuedCount > 0 ? `Uploading ${queuedCount}…` : ''}
          {failedCount > 0 && <span className="text-destructive">{failedCount} failed</span>}
        </span>
      )}
      <RapidCameraCapture
        open={rapidOpen}
        onOpenChange={setRapidOpen}
        reportId={reportId}
        roomName={roomName}
        onClosed={onUploaded}
      />
    </div>
  );
}
