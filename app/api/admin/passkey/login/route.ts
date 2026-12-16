import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import { ADMIN_COOKIE, adminCookieOptions, adminSessionToken } from '@/lib/admin-auth';
import { setPasskeyCounter } from '@/lib/admin-accounts';
import { loadDirectory, saveDirectory, tenantKey } from '@/lib/admin-directory';
import { PASSKEY_COOKIE, checkLogin, requestRp, unpackChallenge } from '@/lib/admin-passkey';
import { clientIp, isAllowedOrigin, rateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';

function loginBody(value: unknown): AuthenticationResponseJSON | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as AuthenticationResponseJSON;
  if (typeof raw.id !== 'string' || raw.id.length < 8 || raw.id.length > 256) return null;
  if (!raw.response || typeof raw.response !== 'object') return null;
  return raw;
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return NextResponse.json({ error: 'Invalid request' }, { status: 403 });
  if (rateLimit(`admin-passkey:${clientIp(request)}`, 30, 15 * 60 * 1000)) {
    return NextResponse.json({ error: 'Too many attempts. Wait a few minutes.' }, { status: 429 });
  }
  const rp = requestRp(request);
  if (!rp) return NextResponse.json({ error: 'This address cannot use a passkey.' }, { status: 400 });

  const cookieStore = await cookies();
  const challenge = unpackChallenge(cookieStore.get(PASSKEY_COOKIE)?.value, 'login');
  if (!challenge) return NextResponse.json({ error: 'The passkey check expired. Try again.' }, { status: 400 });

  let body: AuthenticationResponseJSON | null = null;
  try {
    body = loginBody(await request.json());
  } catch {
    body = null;
  }
  if (!body) return NextResponse.json({ error: 'The passkey could not be checked.' }, { status: 400 });

  const loaded = await loadDirectory(tenantKey());
  if (!loaded) return NextResponse.json({ error: 'Admin accounts could not be loaded.' }, { status: 503 });
  let checked;
  try {
    checked = await checkLogin(body, { challenge: challenge.challenge, origin: rp.origin, rpID: rp.rpID }, loaded.directory);
  } catch {
    checked = null;
  }
  if (!checked || !checked.verified.verified) {
    return NextResponse.json({ error: 'That passkey is not registered for this bakery.' }, { status: 401 });
  }

  const next = setPasskeyCounter(
    loaded.directory,
    checked.found.account.username,
    checked.found.index,
    checked.verified.authenticationInfo.newCounter,
  );
  await saveDirectory(tenantKey(), next, loaded.store);
  const token = adminSessionToken(checked.found.account.username);
  if (!token) return NextResponse.json({ error: 'The admin session could not be created.' }, { status: 503 });

  const response = NextResponse.json({ ok: true, username: checked.found.account.username });
  response.cookies.set(ADMIN_COOKIE, token, adminCookieOptions());
  response.cookies.set(PASSKEY_COOKIE, '', { ...adminCookieOptions(), maxAge: 0 });
  return response;
}
