import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { ADMIN_COOKIE, adminCookieOptions, adminCookieOwner, requireAdmin } from '@/lib/admin-auth';
import { MAX_PASSKEYS, findAccount } from '@/lib/admin-accounts';
import { loadDirectory, tenantKey } from '@/lib/admin-directory';
import { PASSKEY_COOKIE, packChallenge, registrationOptions, requestRp } from '@/lib/admin-passkey';
import { isAllowedOrigin } from '@/lib/rate-limit';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return NextResponse.json({ error: 'Invalid request' }, { status: 403 });
  const denied = await requireAdmin();
  if (denied) return denied;
  const rp = requestRp(request);
  if (!rp) return NextResponse.json({ error: 'This address cannot use a passkey.' }, { status: 400 });

  const cookieStore = await cookies();
  const username = adminCookieOwner(cookieStore.get(ADMIN_COOKIE)?.value);
  if (!username) return NextResponse.json({ error: 'Sign in again before adding a passkey.' }, { status: 401 });
  const loaded = await loadDirectory(tenantKey());
  if (!loaded) return NextResponse.json({ error: 'Admin accounts could not be loaded.' }, { status: 503 });
  const account = findAccount(loaded.directory, username);
  if (!account) {
    return NextResponse.json({ error: 'This sign-in is not saved yet, so a passkey cannot be added.' }, { status: 409 });
  }
  if (account.passkeys.length >= MAX_PASSKEYS) {
    return NextResponse.json({ error: 'This account already has the maximum number of passkeys.' }, { status: 409 });
  }

  const options = await registrationOptions(rp.rpID, username, loaded.directory);
  if (!options) return NextResponse.json({ error: 'A passkey could not be started.' }, { status: 503 });
  const packed = packChallenge('register', options.challenge, username);
  if (!packed) return NextResponse.json({ error: 'A passkey could not be started.' }, { status: 503 });

  const response = NextResponse.json(options);
  response.cookies.set(PASSKEY_COOKIE, packed, { ...adminCookieOptions(), maxAge: 300 });
  return response;
}
