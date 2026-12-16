import { put } from '@vercel/blob';
import { NextResponse } from 'next/server';
import { getSecret } from '@/lib/secrets';
import { clientIp, isAllowedOrigin, rateLimit } from '@/lib/rate-limit';

const MAX_BYTES = 4 * 1024 * 1024;
const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 403 });
  }
  if (rateLimit(`upload:${clientIp(request)}`, 12, 60_000)) {
    return NextResponse.json({ error: 'Too many uploads. Wait a minute.' }, { status: 429 });
  }

  const token = getSecret('BLOB_READ_WRITE_TOKEN');
  if (!token) {
    return NextResponse.json({ error: 'Photo upload is not configured.' }, { status: 503 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid upload' }, { status: 400 });
  }
  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'No file provided' }, { status: 400 });
  }
  if (!ALLOWED.has(file.type)) {
    return NextResponse.json({ error: 'Use a JPEG, PNG, or WebP image' }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'File must be under 4MB' }, { status: 400 });
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'photo';
  try {
    const blob = await put(`inspiration/${Date.now()}-${safeName}`, file, {
      access: 'public',
      contentType: file.type,
      token,
    });
    return NextResponse.json({
      url: blob.url,
      dataUrl: blob.url,
      name: safeName,
      size: file.size,
      type: file.type,
    });
  } catch {
    console.error('Blob upload failed');
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
  }
}
