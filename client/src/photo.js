// Shrinks a card photo in the browser before it's uploaded. Phone photos are
// often 3–5 MB; a card only needs about 1600 pixels on its long side to stay
// sharp enough to read serial numbers, which brings it down to a few hundred KB.

const MAX_SIDE = 1600; // pixels on the longest side
const QUALITY = 0.85; // JPEG quality, 0–1

// Returns a smaller JPEG File, or the original file when it can't be decoded
// here (e.g. HEIC on some browsers) or shrinking wouldn't make it smaller.
export async function shrinkPhoto(file) {
  if (!file || !file.type.startsWith('image/') || file.type === 'image/gif') return file;

  let bitmap;
  try {
    // 'from-image' turns sideways phone photos the right way up, using the
    // rotation the camera stored in the file.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return file; // this browser can't read it; upload as-is (the server allows up to 10 MB)
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  // White behind transparent images (PNG), since JPEG has no transparency.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
  if (!blob || blob.size >= file.size) return file;
  const name = `${file.name.replace(/\.[^.]*$/, '') || 'photo'}.jpg`;
  return new File([blob], name, { type: 'image/jpeg', lastModified: Date.now() });
}

// "4.2 MB", "310 KB"
export const fileSize = (bytes) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
