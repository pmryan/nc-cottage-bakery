import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getConnector, ALLOWED_SECRET_KEYS } from '@/lib/connector-catalog';
import { connectorSummaries } from '@/lib/connectors';
import { canWriteLocalSecrets, publicOrigin, removeLocalSecrets, upsertLocalSecrets } from '@/lib/secrets';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const origin = publicOrigin(request);
  return NextResponse.json({
    writable: canWriteLocalSecrets(),
    origin,
    store: canWriteLocalSecrets() ? '.env.local (gitignored)' : 'Vercel environment variables',
    connectors: connectorSummaries(origin),
  });
}

export async function PUT(request: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  if (!canWriteLocalSecrets()) {
    return NextResponse.json(
      {
        error:
          'This deployment cannot write a local secret file. Add these variables in Vercel: Settings → Environment Variables.',
      },
      { status: 403 }
    );
  }

  let body: { connectorId?: string; values?: Record<string, unknown> };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  const connector = getConnector(typeof body.connectorId === 'string' ? body.connectorId : '');
  if (!connector) {
    return NextResponse.json({ error: 'Unknown connector' }, { status: 404 });
  }

  const allowedKeys = new Set(connector.fields.map((field) => field.key));
  const updates: Record<string, string> = {};
  for (const [key, raw] of Object.entries(body.values || {})) {
    if (!allowedKeys.has(key) || !ALLOWED_SECRET_KEYS.has(key)) continue;
    if (typeof raw !== 'string') continue;
    const value = raw.trim();
    if (!value) continue;
    updates[key] = value;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'No values to save' }, { status: 400 });
  }

  const written = upsertLocalSecrets(updates);
  return NextResponse.json({
    ok: true,
    written,
    store: '.env.local',
    connectors: connectorSummaries(publicOrigin(request)),
  });
}

export async function DELETE(request: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  if (!canWriteLocalSecrets()) {
    return NextResponse.json(
      {
        error:
          'This deployment cannot write a local secret file. Remove these variables in Vercel: Settings → Environment Variables.',
      },
      { status: 403 }
    );
  }

  let body: { connectorId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  const connector = getConnector(typeof body.connectorId === 'string' ? body.connectorId : '');
  if (!connector) {
    return NextResponse.json({ error: 'Unknown connector' }, { status: 404 });
  }

  const removed = removeLocalSecrets(connector.fields.map((field) => field.key));
  return NextResponse.json({
    ok: true,
    removed,
    store: '.env.local',
    connectors: connectorSummaries(publicOrigin(request)),
  });
}
