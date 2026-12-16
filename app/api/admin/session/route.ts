import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { ADMIN_COOKIE, adminCookieOwner, isValidAdminCookie } from '@/lib/admin-auth';

export async function GET() {
  const cookieStore = await cookies();
  const value = cookieStore.get(ADMIN_COOKIE)?.value;
  const authenticated = isValidAdminCookie(value);
  return NextResponse.json(
    { authenticated, username: authenticated ? adminCookieOwner(value) : null },
    { status: authenticated ? 200 : 401 },
  );
}
