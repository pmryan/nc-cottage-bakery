import { NextResponse } from 'next/server';
import {
  ADMIN_COOKIE,
  adminCookieOptions,
  adminSessionToken,
  secretsEqual,
} from '@/lib/admin-auth';
import { clientIp, isAllowedOrigin, rateLimit } from '@/lib/rate-limit';
import { getSecret } from '@/lib/secrets';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 403 });
  }
  if (rateLimit(`admin-login:${clientIp(request)}`, 30, 15 * 60 * 1000)) {
    return NextResponse.json({ error: 'Too many attempts. Wait a few minutes.' }, { status: 429 });
  }
  const expected = getSecret('ADMIN_PASSWORD');
  if (!expected) {
    return NextResponse.json(
      { error: 'Admin password is not configured. Set ADMIN_PASSWORD in the environment.' },
      { status: 503 }
    );
  }

  let password = '';
  try {
    const body = await request.json();
    password = typeof body?.password === 'string' ? body.password : '';
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  if (!password || !secretsEqual(password, expected)) {
    return NextResponse.json({ error: 'Incorrect password' }, { status: 401 });
  }

  const token = adminSessionToken();
  if (!token) {
    return NextResponse.json(
      { error: 'Admin session could not be created. Set AUTH_SECRET or ADMIN_PASSWORD.' },
      { status: 503 }
    );
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_COOKIE, token, adminCookieOptions());
  return response;
}
