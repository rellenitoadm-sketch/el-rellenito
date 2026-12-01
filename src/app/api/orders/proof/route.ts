import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { supabaseAdmin } from '@/lib/supabase';
import { checkRateLimit, recordFailure } from '@/lib/rateLimit';
import { getClientIp } from '@/lib/getClientIp';
import { PROOF_BUCKET } from '@/lib/proof';

/**
 * Sube la foto del comprobante de pago ANTES de enviar el pedido.
 *
 * Antes la foto viajaba como base64 dentro del JSON del pedido: una foto de
 * celular (3–8 MB) pasaba el límite de 4,5 MB de Vercel → 413 y el pedido no
 * entraba; y si entraba, el servidor la descartaba (solo acepta links https).
 * Ahora el navegador la comprime (~200 KB), la sube aquí y el pedido lleva el link.
 *
 * Body = bytes crudos de la imagen (Content-Type: image/*), igual que /api/admin/upload.
 * El nombre es aleatorio (128 bits): el link no se puede adivinar.
 */
const MAX_BYTES = 3 * 1024 * 1024;
const TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

async function ensureBucket() {
  if (!supabaseAdmin) return;
  const { error } = await supabaseAdmin.storage.getBucket(PROOF_BUCKET);
  if (!error) return;
  const { error: createErr } = await supabaseAdmin.storage.createBucket(PROOF_BUCKET, {
    public: true,
    fileSizeLimit: MAX_BYTES,
    allowedMimeTypes: Object.keys(TYPES),
  });
  if (createErr && !/already exists/i.test(createErr.message)) throw createErr;
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const key = `proof:${ip}`;
  if (!checkRateLimit(key).allowed) {
    return NextResponse.json({ error: 'Demasiados intentos seguidos. Espera un minuto.' }, { status: 429 });
  }

  const type = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  const ext = TYPES[type];
  if (!ext) return NextResponse.json({ error: 'Formato no permitido. Usa una foto JPG o PNG.' }, { status: 400 });

  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length === 0) return NextResponse.json({ error: 'No llegó la imagen. Intenta de nuevo.' }, { status: 400 });
  if (bytes.length > MAX_BYTES) return NextResponse.json({ error: 'La foto es muy pesada. Toma una captura de pantalla del comprobante.' }, { status: 413 });
  recordFailure(key); // cuenta cada subida hacia el tope por IP (5 por minuto)

  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'Subida no disponible. Escribe el número de referencia.' }, { status: 503 });
  }

  const path = `${new Date().toISOString().slice(0, 10)}/${randomBytes(16).toString('hex')}.${ext}`;
  try {
    await ensureBucket();
    const { error } = await supabaseAdmin.storage
      .from(PROOF_BUCKET)
      .upload(path, bytes, { contentType: type, upsert: false, cacheControl: '31536000' });
    if (error) throw error;
  } catch (err) {
    console.error('Proof upload:', err);
    return NextResponse.json({ error: 'No se pudo subir la foto. Intenta de nuevo o escribe el número de referencia.' }, { status: 500 });
  }

  const { data } = supabaseAdmin.storage.from(PROOF_BUCKET).getPublicUrl(path);
  return NextResponse.json({ url: data.publicUrl }, { status: 201 });
}
