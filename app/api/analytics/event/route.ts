import { NextResponse } from 'next/server';
import { analyticsBackend, appendEvent, sanitizeClientEvent } from '@/lib/analytics';
import { clientIp, isAllowedOrigin, rateLimit } from '@/lib/rate-limit';
import { storagePrefix } from '@/lib/site';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 403 });
  }
  if (rateLimit(`analytics:${clientIp(request)}`, 40, 60_000)) {
    return NextResponse.json({ ok: true, stored: false });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  const event = sanitizeClientEvent(body, storagePrefix());
  if (!event) return NextResponse.json({ error: 'Invalid event' }, { status: 400 });
  const stored = await appendEvent(event);
  return NextResponse.json({ ok: true, stored, source: analyticsBackend() });
}
