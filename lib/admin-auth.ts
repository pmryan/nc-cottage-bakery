import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getSecret } from './secrets';

export const ADMIN_COOKIE = 'sfb_admin';
const SESSION_TTL_SECONDS = 60 * 60 * 12;

function signingKey(): string | null {
  return getSecret('AUTH_SECRET') || getSecret('ADMIN_PASSWORD') || null;
}

export async function requireAdmin(): Promise<NextResponse | null> {
  const cookieStore = await cookies();
  if (!isValidAdminCookie(cookieStore.get(ADMIN_COOKIE)?.value)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return null;
}

export function adminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  };
}

export function adminSessionToken(): string | null {
  const key = signingKey();
  if (!key) return null;
  return createHmac('sha256', key).update('sfb-admin-session-v1').digest('hex');
}

export function secretsEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  const len = Math.max(aBuf.length, bBuf.length, 1);
  const aPad = Buffer.alloc(len);
  const bPad = Buffer.alloc(len);
  aBuf.copy(aPad);
  bBuf.copy(bPad);
  const sameLength = aBuf.length === bBuf.length;
  return timingSafeEqual(aPad, bPad) && sameLength;
}

export function isValidAdminCookie(value: string | undefined): boolean {
  const expected = adminSessionToken();
  if (!expected || !value) return false;
  return secretsEqual(value, expected);
}
