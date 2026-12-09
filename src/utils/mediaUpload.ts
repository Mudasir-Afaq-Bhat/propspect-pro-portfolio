import { compressImage } from './imageCompression';

/**
 * Determine a safe audio extension + mime type from a File/Blob.
 * Falls back to webm because that's what MediaRecorder produces.
 */
export function audioInfo(file: File | Blob): { ext: string; mime: string } {
  const t = (file.type || '').toLowerCase();
  if (t.includes('webm')) return { ext: 'webm', mime: 'audio/webm' };
  if (t.includes('mpeg') || t.includes('mp3')) return { ext: 'mp3', mime: 'audio/mpeg' };
  if (t.includes('mp4') || t.includes('m4a') || t.includes('aac')) return { ext: 'm4a', mime: 'audio/mp4' };
  if (t.includes('wav')) return { ext: 'wav', mime: 'audio/wav' };
  if (t.includes('ogg')) return { ext: 'ogg', mime: 'audio/ogg' };

  // Try to derive from filename if it's a File
  const name = (file as File).name || '';
  const nameExt = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
  switch (nameExt) {
    case 'webm': return { ext: 'webm', mime: 'audio/webm' };
    case 'mp3':  return { ext: 'mp3',  mime: 'audio/mpeg' };
    case 'm4a':  return { ext: 'm4a',  mime: 'audio/mp4' };
    case 'mp4':  return { ext: 'm4a',  mime: 'audio/mp4' };
    case 'aac':  return { ext: 'm4a',  mime: 'audio/mp4' };
    case 'wav':  return { ext: 'wav',  mime: 'audio/wav' };
    case 'ogg':  return { ext: 'ogg',  mime: 'audio/ogg' };
  }
  return { ext: 'webm', mime: 'audio/webm' };
}

/**
 * Re-encode any image (or arbitrary blob that the browser can decode) into a
 * guaranteed JPEG File with the given base name (no extension). The returned
 * File is named `${baseName}.jpg` with mime `image/jpeg`.
 */
export async function toJpegFile(input: File | Blob, baseName: string): Promise<File> {
  const asFile =
    input instanceof File
      ? input
      : new File([input], 'source', { type: input.type || 'image/jpeg' });

  const compressed = await compressImage(asFile, {
    maxWidth: 1920,
    maxHeight: 1920,
    quality: 0.8,
    outputType: 'image/jpeg',
  });

  return new File([compressed], `${baseName}.jpg`, { type: 'image/jpeg' });
}

/**
 * Fetch a URL with retries. Returns a Blob or throws after all retries fail.
 */
export async function fetchWithRetry(url: string, retries = 2, backoffMs = 500): Promise<Blob> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.blob();
    } catch (e) {
      lastErr = e;
      if (attempt < retries) await new Promise((r) => setTimeout(r, backoffMs * (attempt + 1)));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Failed to fetch');
}
