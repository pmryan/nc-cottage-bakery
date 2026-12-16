import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getSecret } from './secrets';

export const ADMIN_COOKIE = 'bakery_admin';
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

export function adminSessionToken(who = 'bakery', nowSeconds = Math.floor(Date.now() / 1000)): string | null {
  const key = signingKey();
  if (!key) return null;
  const payload = Buffer.from(
    JSON.stringify({ v: 1, exp: nowSeconds + SESSION_TTL_SECONDS, who: who.slice(0, 32) }),
    'utf8',
  ).toString('base64url');
  const mac = createHmac('sha256', key).update(payload).digest('base64url');
  return `${payload}.${mac}`;
}

export function adminCookieOwner(value: string | undefined): string | null {
  if (!isValidAdminCookie(value)) return null;
  const payload = value?.split('.')[0];
  if (!payload) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { who?: string };
    return typeof data.who === 'string' ? data.who : 'bakery';
  } catch {
    return 'bakery';
  }
}

export function secretsEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  const len = Math.max(aBuf.length, bBuf.length, 1);
  const aPad = Buffer.alloc(len);
  const bPad = Buffer.alloc(len);
  aBuf.copy(aPad);
  bBuf.copy(bPad);
  return timingSafeEqual(aPad, bPad) && aBuf.length === bBuf.length;
}

export function isValidAdminCookie(value: string | undefined, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  const key = signingKey();
  if (!key || !value) return false;
  const parts = value.split('.');
  if (parts.length !== 2) return false;
  const [payload, mac] = parts;
  if (!payload || !mac) return false;
  const expected = createHmac('sha256', key).update(payload).digest('base64url');
  if (!secretsEqual(mac, expected)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp?: number };
    return typeof data.exp === 'number' && data.exp > nowSeconds;
  } catch {
    return false;
  }
}
