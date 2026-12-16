import { NextResponse } from 'next/server';
import { ADMIN_COOKIE, adminCookieOptions, adminSessionToken } from '@/lib/admin-auth';
import { loginWithPassword } from '@/lib/admin-login';
import { clientIp, isAllowedOrigin, rateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 403 });
  }
  if (rateLimit(`admin-login:${clientIp(request)}`, 30, 15 * 60 * 1000)) {
    return NextResponse.json({ error: 'Too many attempts. Wait a few minutes.' }, { status: 429 });
  }

  let username = '';
  let password = '';
  try {
    const body = await request.json();
    username = typeof body?.username === 'string' ? body.username : '';
    password = typeof body?.password === 'string' ? body.password : '';
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  const result = await loginWithPassword(username, password);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });

  const token = adminSessionToken(result.username);
  if (!token) return NextResponse.json({ error: 'The admin session could not be created.' }, { status: 503 });

  const response = NextResponse.json({ ok: true, username: result.username });
  response.cookies.set(ADMIN_COOKIE, token, adminCookieOptions());
  return response;
}
