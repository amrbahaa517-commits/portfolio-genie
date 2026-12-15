export interface CompressedImage {
  dataUrl: string;
  base64: string;
  mimeType: string;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read the image.'));
    reader.readAsDataURL(file);
  });
}

function split(dataUrl: string, fallbackMime: string): CompressedImage {
  const comma = dataUrl.indexOf(',');
  const header = comma >= 0 ? dataUrl.slice(0, comma) : '';
  const match = header.match(/^data:([^;]+);base64$/);
  return {
    dataUrl,
    base64: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl,
    mimeType: match ? match[1] : fallbackMime,
  };
}

// Photos arrive from a phone at several megabytes and are stored inline in the
// portfolio record, so one upload can dominate the whole public payload. Downscale
// and re-encode in the browser before upload: same picture on screen, a fraction of
// the bytes. Falls back to the untouched file if the browser cannot decode it.
export async function compressImageFile(
  file: File,
  maxEdge = 1200,
  quality = 0.82,
): Promise<CompressedImage> {
  const original = await readAsDataUrl(file);
  try {
    const bitmap = await createImageBitmap(file);
    const longest = Math.max(bitmap.width, bitmap.height);
    const scale = longest > maxEdge ? maxEdge / longest : 1;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return split(original, file.type || 'image/jpeg');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, width, height);
    if (typeof bitmap.close === 'function') bitmap.close();
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length >= original.length) return split(original, file.type || 'image/jpeg');
    return split(dataUrl, 'image/jpeg');
  } catch {
    return split(original, file.type || 'image/jpeg');
  }
}
