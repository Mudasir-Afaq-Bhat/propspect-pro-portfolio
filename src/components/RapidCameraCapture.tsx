import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Camera, X, RefreshCw, Zap, ZapOff, RotateCcw, AlertCircle, Loader2, Check, Gauge } from 'lucide-react';
import { toast } from 'sonner';
import { captureUploadQueue, type QueueItem } from '@/utils/captureUploadQueue';
import { cn } from '@/lib/utils';

interface RapidCameraCaptureProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reportId: string;
  roomName: string;
  onClosed?: () => void;
}

type Tier = 'high' | 'lite';
type CameraError = { title: string; detail?: string; name?: string };
type NavigatorWithDeviceHints = Navigator & {
  deviceMemory?: number;
  userAgentData?: { mobile?: boolean };
};
type TorchCapabilities = MediaTrackCapabilities & { torch?: boolean };
type TorchConstraint = MediaTrackConstraintSet & { torch?: boolean };

function getErrorName(err: unknown): string {
  if (err instanceof DOMException || err instanceof Error) return err.name;
  if (err && typeof err === 'object' && 'name' in err) return String(err.name || '');
  return '';
}

function getErrorMessage(err: unknown): string | undefined {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object' && 'message' in err) return String(err.message || '');
  return undefined;
}

function detectTier(): Tier {
  if (typeof navigator === 'undefined') return 'high';
  const cores = (navigator.hardwareConcurrency as number | undefined) ?? 8;
  const nav = navigator as NavigatorWithDeviceHints;
  const mem = nav.deviceMemory ?? 8;
  const uaLow = nav.userAgentData?.mobile && cores <= 6;
  if (cores < 6 || mem < 4 || uaLow) return 'lite';
  return 'high';
}

function isInAppWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /(FBAN|FBAV|Instagram|Line|MicroMessenger|WeChat|GSA|FB_IAB)/i.test(ua);
}

function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent || '');
}

function shouldRetryWithLooserConstraints(err: unknown): boolean {
  const name = getErrorName(err);
  return name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError' || name === 'NotFoundError' || name === 'AbortError';
}

function friendlyError(err: unknown): { title: string; detail?: string } {
  const name = getErrorName(err);
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return { title: 'Camera requires HTTPS', detail: 'Open the app on a secure (https) URL.' };
  }
  if (isInAppWebView()) {
    return { title: 'Open in Chrome to use the camera', detail: 'In-app browsers often block camera access. Tap the menu → Open in Chrome.' };
  }
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return { title: 'Camera blocked', detail: 'Tap the lock icon in the address bar → Site settings → Camera → Allow, then reload.' };
    case 'NotReadableError':
    case 'TrackStartError':
      return { title: 'Camera is in use', detail: 'Close other apps using the camera and try again.' };
    case 'NotFoundError':
    case 'OverconstrainedError':
      return { title: 'Camera not available', detail: 'No matching camera found on this device.' };
    case 'AbortError':
      return { title: 'Camera start aborted', detail: 'Please try again.' };
    default:
      return { title: getErrorMessage(err) || 'Camera could not be started', detail: name || undefined };
  }
}

export function RapidCameraCapture({
  open,
  onOpenChange,
  reportId,
  roomName,
  onClosed,
}: RapidCameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const encodingRef = useRef(false);
  const userStartedRef = useRef(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [items, setItems] = useState<QueueItem[]>([]);
  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState<CameraError | null>(null);
  const [flash, setFlash] = useState(false);
  const initialTier = useMemo(() => detectTier(), []);
  const [tier, setTier] = useState<Tier>(initialTier);
  const requiresTapToStart = useMemo(() => isAndroidDevice(), []);

  useEffect(() => {
    const unsub = captureUploadQueue.subscribe((all) => {
      setItems(all.filter((i) => i.reportId === reportId && i.roomName === roomName));
    });
    return () => { unsub(); };
  }, [reportId, roomName]);

  useEffect(() => {
    if (!open) {
      stopStream();
      userStartedRef.current = false;
      setCameraError(null);
      return;
    }
    if (requiresTapToStart && !userStartedRef.current) {
      stopStream();
      setStarting(false);
      return stopStream;
    }
    startStream();
    return stopStream;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tier, requiresTapToStart]);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setTorchOn(false);
    setTorchSupported(false);
  };

  const constraintsFor = (mode: 'environment' | 'user', t: Tier): MediaStreamConstraints => {
    if (t === 'lite') {
      return {
        audio: false,
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1280, max: 1280 },
          height: { ideal: 720, max: 720 },
          frameRate: { ideal: 24, max: 30 },
        },
      };
    }
    return {
      audio: false,
      video: {
        facingMode: { ideal: mode },
        width: { ideal: 1920 },
        height: { ideal: 1920 },
      },
    };
  };

  const startStream = async () => {
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      const f = friendlyError({ name: 'NotFoundError' });
      toast.error(f.title, { description: f.detail });
      setCameraError({ ...f, name: 'NotFoundError' });
      return;
    }
    setStarting(true);
    try {
      stopStream();
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraintsFor(facingMode, tier));
      } catch (e: unknown) {
        if (!shouldRetryWithLooserConstraints(e)) throw e;
        // Fallback 1: drop to lite if we were high
        if (tier === 'high') {
          try {
            stream = await navigator.mediaDevices.getUserMedia(constraintsFor(facingMode, 'lite'));
            setTier('lite');
          } catch (liteError: unknown) {
            if (!shouldRetryWithLooserConstraints(liteError)) throw liteError;
            // Fallback 2: minimal
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          }
        } else {
          // Already lite — try minimal
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      const track = stream.getVideoTracks()[0];
      const caps = (track.getCapabilities?.() || {}) as TorchCapabilities;
      setTorchSupported(!!caps.torch);
    } catch (e: unknown) {
      const f = friendlyError(e);
      toast.error(f.title, { description: f.detail });
      setCameraError({ ...f, name: getErrorName(e) || 'CameraError' });
      stopStream();
    } finally {
      setStarting(false);
    }
  };

  const requestStart = () => {
    userStartedRef.current = true;
    startStream();
  };

  const toggleFacing = async () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    const track = streamRef.current?.getVideoTracks()[0];
    // Try cheap path: applyConstraints (avoids tearing down the pipeline on Android)
    if (track) {
      try {
        await track.applyConstraints({ facingMode: { ideal: next } });
        setFacingMode(next);
        return;
      } catch {
        // fall through to full restart
      }
    }
    setFacingMode(next);
  };

  // Restart stream when facingMode changes via full restart (only if applyConstraints failed above)
  useEffect(() => {
    if (!open) return;
    // The effect above (open/tier) will restart on tier changes; for facing changes via restart path,
    // we re-trigger by toggling a key on the stream — simplest is to call startStream when facingMode changes
    // and there is no active track matching it.
    const track = streamRef.current?.getVideoTracks()[0];
    const current = track?.getSettings?.().facingMode;
    if (track && current !== facingMode) {
      startStream();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facingMode]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn } as TorchConstraint] });
      setTorchOn(!torchOn);
    } catch {
      toast.error('Torch not available');
    }
  };

  const encodeBlob = async (video: HTMLVideoElement): Promise<Blob | null> => {
    const quality = tier === 'lite' ? 0.7 : 0.85;
    const w = video.videoWidth;
    const h = video.videoHeight;
    // Off-main-thread path
    try {
      if (typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap !== 'undefined') {
        const bitmap = await createImageBitmap(video);
        const off = new OffscreenCanvas(w, h);
        const ctx = off.getContext('2d');
        if (!ctx) throw new Error('OffscreenCanvas context unavailable');
        ctx.drawImage(bitmap, 0, 0, w, h);
        bitmap.close?.();
        if (typeof off.convertToBlob === 'function') {
          return await off.convertToBlob({ type: 'image/jpeg', quality });
        }
      }
    } catch {
      // fall through to canvas path
    }
    // Fallback: main-thread canvas + toBlob
    const canvas = canvasRef.current || (canvasRef.current = document.createElement('canvas'));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, w, h);
    return await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality),
    );
  };

  const shoot = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    if (encodingRef.current) return; // throttle: wait for previous encode
    encodingRef.current = true;
    if (tier !== 'lite') {
      setFlash(true);
      setTimeout(() => setFlash(false), 120);
    }
    try {
      const blob = await encodeBlob(video);
      if (blob) captureUploadQueue.enqueue(reportId, roomName, blob);
    } catch (e) {
      console.error('shoot encode failed', e);
    } finally {
      encodingRef.current = false;
    }
  };

  const handleClose = () => {
    onOpenChange(false);
    onClosed?.();
  };

  const queued = items.filter((i) => i.status === 'pending' || i.status === 'uploading').length;
  const done = items.filter((i) => i.status === 'done').length;
  const failed = items.filter((i) => i.status === 'error').length;

  return (
    <Dialog open={open} onOpenChange={(v) => v && onOpenChange(true)}>
      <DialogContent
        className="!fixed !inset-0 !left-0 !top-0 !translate-x-0 !translate-y-0 !max-w-none !w-screen !h-[100dvh] !p-0 !m-0 !gap-0 !rounded-none !border-0 !bg-black !shadow-none flex flex-col overflow-hidden"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
      >
        <div className="relative w-full h-full flex flex-col min-h-0">
          {/* Top bar */}
          <div className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between p-3 bg-gradient-to-b from-black/70 to-transparent text-white">
            <div className="text-sm">
              <div className="font-semibold truncate max-w-[60vw]">{roomName}</div>
              <div className="text-xs opacity-80">
                {done} uploaded · {queued} queued{failed ? ` · ${failed} failed` : ''}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                className="text-white hover:bg-white/20 h-8 px-2 text-[11px] gap-1"
                onClick={() => setTier((t) => (t === 'high' ? 'lite' : 'high'))}
                title="Toggle quality (HQ uses more CPU; Lite is smoother on older phones)"
              >
                <Gauge className="h-3.5 w-3.5" />
                {tier === 'high' ? 'HQ' : 'Lite'}
              </Button>
              {torchSupported && (
                <Button size="icon" variant="ghost" className="text-white hover:bg-white/20" onClick={toggleTorch}>
                  {torchOn ? <Zap className="h-5 w-5" /> : <ZapOff className="h-5 w-5" />}
                </Button>
              )}
              <Button
                size="icon"
                variant="ghost"
                className="text-white hover:bg-white/20"
                onClick={toggleFacing}
              >
                <RotateCcw className="h-5 w-5" />
              </Button>
              <Button size="icon" variant="ghost" className="text-white hover:bg-white/20" onClick={handleClose}>
                <X className="h-6 w-6" />
              </Button>
            </div>
          </div>

          {/* Video */}
          <div className="flex-1 relative overflow-hidden bg-black min-h-0">
            <video
              ref={videoRef}
              className="absolute inset-0 w-full h-full object-contain"
              playsInline
              muted
              autoPlay
            />
            {starting && (
              <div className="absolute inset-0 flex items-center justify-center text-white">
                <Loader2 className="h-8 w-8 animate-spin" />
              </div>
            )}
            {!starting && !streamRef.current && (cameraError || requiresTapToStart) && (
              <div className="absolute inset-0 flex items-center justify-center p-6 text-white bg-black/80">
                <div className="max-w-sm text-center space-y-4">
                  {cameraError ? (
                    <>
                      <AlertCircle className="mx-auto h-10 w-10 text-red-300" />
                      <div>
                        <div className="font-semibold">{cameraError.title}</div>
                        {cameraError.detail && <div className="mt-1 text-sm text-white/80">{cameraError.detail}</div>}
                        {cameraError.name && <div className="mt-2 text-xs text-white/50">{cameraError.name}</div>}
                      </div>
                    </>
                  ) : (
                    <>
                      <Camera className="mx-auto h-10 w-10" />
                      <div>
                        <div className="font-semibold">Start camera</div>
                        <div className="mt-1 text-sm text-white/80">Android may require a tap before opening the camera.</div>
                      </div>
                    </>
                  )}
                  <Button onClick={requestStart} className="bg-white text-black hover:bg-white/90">
                    {cameraError ? 'Try again' : 'Open camera'}
                  </Button>
                </div>
              </div>
            )}
            {flash && <div className="absolute inset-0 bg-white opacity-60 pointer-events-none" />}
          </div>

          {/* Bottom controls (in-flow so they always fit) */}
          <div
            className="relative z-20 bg-black/85 backdrop-blur px-4 pt-3 shrink-0"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          >
            {items.length > 0 && (
              <div className="flex gap-2 overflow-x-auto mb-3 pb-1">
                {items.slice(-12).reverse().map((it) => (
                  <button
                    key={it.id}
                    onClick={() => it.status === 'error' && captureUploadQueue.retry(it.id)}
                    className={cn(
                      'relative shrink-0 h-12 w-12 rounded-md overflow-hidden border-2',
                      it.status === 'done' && 'border-green-500',
                      it.status === 'uploading' && 'border-yellow-400',
                      it.status === 'pending' && 'border-white/50',
                      it.status === 'error' && 'border-red-500',
                    )}
                    title={it.status === 'error' ? `Retry: ${it.error || 'failed'}` : it.status}
                  >
                    <img src={it.thumbUrl} alt="" className="h-full w-full object-cover" />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                      {it.status === 'uploading' && <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />}
                      {it.status === 'done' && <Check className="h-3.5 w-3.5 text-green-400" />}
                      {it.status === 'error' && <AlertCircle className="h-3.5 w-3.5 text-red-400" />}
                      {it.status === 'pending' && <RefreshCw className="h-3.5 w-3.5 text-white/80" />}
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center justify-center">
              <button
                onClick={shoot}
                onDoubleClick={(e) => e.preventDefault()}
                onTouchEnd={(e) => { e.preventDefault(); shoot(); }}
                disabled={starting}
                style={{ touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent', WebkitUserSelect: 'none', userSelect: 'none' }}
                className="h-16 w-16 sm:h-20 sm:w-20 rounded-full bg-white border-4 border-white/40 active:scale-95 transition-transform disabled:opacity-50 flex items-center justify-center select-none touch-manipulation"
                aria-label="Take photo"
              >
                <Camera className="h-7 w-7 sm:h-8 sm:w-8 text-black" />
              </button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
