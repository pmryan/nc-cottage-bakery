import { NextResponse } from 'next/server';
import {
  ADMIN_COOKIE,
  adminCookieOptions,
  adminSessionToken,
  secretsEqual,
} from '@/lib/admin-auth';
import { clientIp, isAllowedOrigin, rateLimit } from '@/lib/rate-limit';
import { getSecret } from '@/lib/secrets';
import { bakeryOwners } from '@/lib/site';

export const runtime = 'nodejs';

function ownerPassword(id: string): string | undefined {
  return getSecret(`OWNER_PASSWORD_${id.toUpperCase()}`);
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 403 });
  }
  if (rateLimit(`admin-login:${clientIp(request)}`, 30, 15 * 60 * 1000)) {
    return NextResponse.json({ error: 'Too many attempts. Wait a few minutes.' }, { status: 429 });
  }

  let password = '';
  let ownerId = '';
  try {
    const body = await request.json();
    password = typeof body?.password === 'string' ? body.password : '';
    ownerId = typeof body?.ownerId === 'string' ? body.ownerId.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24) : '';
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  const owners = bakeryOwners();
  const owner = owners.find((item) => item.id === ownerId);
  let who = 'bakery';
  let expected = getSecret('ADMIN_PASSWORD');
  if (owner) {
    const personal = ownerPassword(owner.id);
    if (!personal) {
      return NextResponse.json(
        { error: `${owner.name}'s sign-in is not set up yet. The bakery password still works.` },
        { status: 503 },
      );
    }
    expected = personal;
    who = owner.id;
  }

  if (!expected) {
    return NextResponse.json({ error: 'Owner sign-in is not set up yet.' }, { status: 503 });
  }
  if (!password || !secretsEqual(password, expected)) {
    return NextResponse.json({ error: 'That password did not work.' }, { status: 401 });
  }

  const token = adminSessionToken(who);
  if (!token) {
    return NextResponse.json({ error: 'The owner session could not be created.' }, { status: 503 });
  }

  const response = NextResponse.json({ ok: true, who });
  response.cookies.set(ADMIN_COOKIE, token, adminCookieOptions());
  return response;
}
