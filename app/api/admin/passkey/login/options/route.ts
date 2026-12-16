import { NextResponse } from 'next/server';
import { adminCookieOptions } from '@/lib/admin-auth';
import { PASSKEY_COOKIE, loginOptions, packChallenge, requestRp } from '@/lib/admin-passkey';
import { clientIp, isAllowedOrigin, rateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return NextResponse.json({ error: 'Invalid request' }, { status: 403 });
  if (rateLimit(`admin-passkey:${clientIp(request)}`, 30, 15 * 60 * 1000)) {
    return NextResponse.json({ error: 'Too many attempts. Wait a few minutes.' }, { status: 429 });
  }
  const rp = requestRp(request);
  if (!rp) return NextResponse.json({ error: 'This address cannot use a passkey.' }, { status: 400 });
  const options = await loginOptions(rp.rpID);
  const packed = packChallenge('login', options.challenge);
  if (!packed) return NextResponse.json({ error: 'A passkey could not be started.' }, { status: 503 });
  const response = NextResponse.json(options);
  response.cookies.set(PASSKEY_COOKIE, packed, { ...adminCookieOptions(), maxAge: 300 });
  return response;
}
