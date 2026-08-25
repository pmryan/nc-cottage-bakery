import { put } from '@vercel/blob';
import { NextResponse } from 'next/server';
import { getSecret } from '@/lib/secrets';

export async function POST(request: Request) {
  const formData = await request.formData();
  const file = formData.get('file') as File;

  if (!file) {
    return NextResponse.json({ error: 'No file provided' }, { status: 400 });
  }

  // Basic validation
  if (!file.type.startsWith('image/')) {
    return NextResponse.json({ error: 'Only images are allowed' }, { status: 400 });
  }

  if (file.size > 4 * 1024 * 1024) {
    return NextResponse.json({ error: 'File too large (max 4MB)' }, { status: 400 });
  }

  try {
    // Basic filename sanitization (prevent path traversal junk in the blob key)
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    const token = getSecret('BLOB_READ_WRITE_TOKEN');
    const blob = await put(`inspiration/${Date.now()}-${safeName}`, file, {
      access: 'public',
      contentType: file.type,
      ...(token ? { token } : {}),
    });

    return NextResponse.json({
      url: blob.url,
      name: file.name,
      size: file.size,
      type: file.type,
    });
  } catch (error) {
    console.error('Blob upload failed:', error);
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
  }
}
