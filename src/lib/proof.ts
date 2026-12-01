/** Bucket de Supabase Storage donde quedan las fotos de comprobantes de pago. */
export const PROOF_BUCKET = 'comprobantes';

/**
 * ¿El link del comprobante es uno subido por /api/orders/proof?
 * El pedido solo guarda links de nuestro bucket (no cualquier https ajeno).
 */
export function isProofUrl(v: unknown): v is string {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (typeof v !== 'string' || v.length > 600 || !base) return false;
  return v.startsWith(`${base.replace(/\/$/, '')}/storage/v1/object/public/${PROOF_BUCKET}/`);
}

/**
 * Achica la foto en el teléfono antes de subirla: lado mayor 1400 px, JPEG 0,75.
 * Un comprobante de 5 MB queda en ~150–300 KB y sigue legible.
 * Si el navegador no puede decodificarla (p. ej. HEIC en Android), devuelve el archivo tal cual.
 */
export async function compressProof(file: File): Promise<Blob> {
  const MAX = 1400;
  try {
    const url = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    }).finally(() => setTimeout(() => URL.revokeObjectURL(url), 0));
    const scale = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#fff'; // PNG con transparencia → fondo blanco, no negro
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', 0.75));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}
