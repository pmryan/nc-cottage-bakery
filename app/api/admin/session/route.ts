import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { ADMIN_COOKIE, isValidAdminCookie } from '@/lib/admin-auth';

export async function GET() {
  const cookieStore = await cookies();
  const authenticated = isValidAdminCookie(cookieStore.get(ADMIN_COOKIE)?.value);
  return NextResponse.json(
    { authenticated },
    { status: authenticated ? 200 : 401 }
  );
}
