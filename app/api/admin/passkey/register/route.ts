import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import type { RegistrationResponseJSON } from '@simplewebauthn/types';
import { ADMIN_COOKIE, adminCookieOptions, adminCookieOwner, requireAdmin } from '@/lib/admin-auth';
import { rememberPasskey } from '@/lib/admin-accounts';
import { loadDirectory, saveDirectory, tenantKey } from '@/lib/admin-directory';
import { PASSKEY_COOKIE, checkRegistration, requestRp, unpackChallenge } from '@/lib/admin-passkey';
import { isAllowedOrigin } from '@/lib/rate-limit';

export const runtime = 'nodejs';

function registrationBody(value: unknown): RegistrationResponseJSON | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as RegistrationResponseJSON;
  if (typeof raw.id !== 'string' || raw.id.length < 8 || raw.id.length > 256) return null;
  if (!raw.response || typeof raw.response !== 'object') return null;
  return raw;
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return NextResponse.json({ error: 'Invalid request' }, { status: 403 });
  const denied = await requireAdmin();
  if (denied) return denied;
  const rp = requestRp(request);
  if (!rp) return NextResponse.json({ error: 'This address cannot use a passkey.' }, { status: 400 });

  const cookieStore = await cookies();
  const username = adminCookieOwner(cookieStore.get(ADMIN_COOKIE)?.value);
  const challenge = unpackChallenge(cookieStore.get(PASSKEY_COOKIE)?.value, 'register');
  if (!username || !challenge || challenge.username !== username) {
    return NextResponse.json({ error: 'The passkey check expired. Try again.' }, { status: 400 });
  }

  let body: RegistrationResponseJSON | null = null;
  try {
    body = registrationBody(await request.json());
  } catch {
    body = null;
  }
  if (!body) return NextResponse.json({ error: 'The passkey could not be checked.' }, { status: 400 });

  let verified;
  try {
    verified = await checkRegistration(body, { challenge: challenge.challenge, origin: rp.origin, rpID: rp.rpID });
  } catch {
    return NextResponse.json({ error: 'The passkey could not be checked.' }, { status: 400 });
  }
  if (!verified.verified || !verified.registrationInfo) {
    return NextResponse.json({ error: 'The passkey could not be checked.' }, { status: 400 });
  }

  const loaded = await loadDirectory(tenantKey());
  if (!loaded) return NextResponse.json({ error: 'Admin accounts could not be loaded.' }, { status: 503 });
  const info = verified.registrationInfo;
  const next = rememberPasskey(loaded.directory, username, {
    id: Buffer.from(info.credentialID).toString('base64url'),
    publicKey: Buffer.from(info.credentialPublicKey).toString('base64url'),
    counter: info.counter,
    createdAt: new Date().toISOString(),
  });
  if (!next) return NextResponse.json({ error: 'This account cannot take another passkey.' }, { status: 409 });
  const saved = await saveDirectory(tenantKey(), next, loaded.store);
  if (!saved) return NextResponse.json({ error: 'The passkey could not be saved.' }, { status: 503 });

  const response = NextResponse.json({ ok: true });
  response.cookies.set(PASSKEY_COOKIE, '', { ...adminCookieOptions(), maxAge: 0 });
  return response;
}
