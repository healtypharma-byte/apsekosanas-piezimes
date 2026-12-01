// Foto saspiešana pirms saglabāšanas: garākā mala līdz 1600 px, JPEG.
// Telefona foto (4–8 MB) kļūst ~300 KB, tāpēc ierīcē var glabāt simtiem bilžu.

const MAX_SIDE = 1600;
export const FOLDER_MAX_SIDE = 2400; // mapju foto glabā detalizētāk (plaisas, izmēri)
const QUALITY = 0.82;

export async function compressImage(file, maxSide = MAX_SIDE) {
  const bitmap = await loadBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', QUALITY));
  if (!blob) throw new Error('Neizdevās apstrādāt foto');
  return { blob, w, h };
}

async function loadBitmap(file) {
  if ('createImageBitmap' in window) {
    try {
      // imageOrientation pagriež telefona bildes pareizi pēc EXIF.
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch { /* vecāks pārlūks – mēģina ar <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}
