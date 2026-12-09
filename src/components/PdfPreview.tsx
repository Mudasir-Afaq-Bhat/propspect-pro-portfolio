import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
// @ts-ignore - vite worker import
import PdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker';

// Initialize the worker once
if (typeof window !== 'undefined' && !(pdfjsLib as any).GlobalWorkerOptions.workerPort) {
  (pdfjsLib as any).GlobalWorkerOptions.workerPort = new PdfWorker();
}

interface PdfPreviewProps {
  /** Object URL or PDF blob/bytes */
  data: Blob | ArrayBuffer | Uint8Array | null;
  className?: string;
}

/**
 * Renders a PDF inline using PDF.js so Chrome's built-in PDF viewer
 * (which can behave inconsistently in embedded previews) is not used.
 */
export const PdfPreview = ({ data, className }: PdfPreviewProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!data || !containerRef.current) return;
    let cancelled = false;
    const container = containerRef.current;

    const render = async () => {
      setLoading(true);
      setError(null);
      container.innerHTML = '';
      try {
        let u8: Uint8Array;
        if (data instanceof Blob) u8 = new Uint8Array(await data.arrayBuffer());
        else if (data instanceof Uint8Array) u8 = new Uint8Array(data);
        else u8 = new Uint8Array(data);

        const loadingTask = (pdfjsLib as any).getDocument({ data: u8 });
        const pdf = await loadingTask.promise;
        if (cancelled) return;

        const containerWidth = container.clientWidth || 800;
        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
          if (cancelled) return;
          const page = await pdf.getPage(pageNum);
          const baseViewport = page.getViewport({ scale: 1 });
          const scale = Math.min(2, containerWidth / baseViewport.width);
          const viewport = page.getViewport({ scale });

          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d')!;
          const dpr = window.devicePixelRatio || 1;
          canvas.width = viewport.width * dpr;
          canvas.height = viewport.height * dpr;
          canvas.style.width = `${viewport.width}px`;
          canvas.style.height = `${viewport.height}px`;
          canvas.className = 'mx-auto mb-4 shadow-md rounded bg-white';
          ctx.scale(dpr, dpr);

          container.appendChild(canvas);
          await page.render({ canvasContext: ctx, viewport }).promise;
        }
      } catch (e: any) {
        if (!cancelled) {
          console.error('PDF render error:', e);
          setError(e?.message || 'Failed to render PDF');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    render();
    return () => {
      cancelled = true;
    };
  }, [data]);

  return (
    <div className={className}>
      {loading && (
        <div className="flex items-center justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        </div>
      )}
      {error && (
        <div className="text-sm text-destructive py-4 text-center">{error}</div>
      )}
      <div ref={containerRef} className="w-full overflow-auto" />
    </div>
  );
};
