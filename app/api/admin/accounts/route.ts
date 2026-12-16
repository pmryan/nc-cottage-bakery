import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { ADMIN_COOKIE, adminCookieOwner, requireAdmin } from '@/lib/admin-auth';
import {
  type AdminAccount,
  MIN_NEW_PASSWORD,
  MAX_PASSWORD,
  addAccount,
  hashPassword,
  normalizeUsername,
} from '@/lib/admin-accounts';
import { adminStoreNote, loadDirectory, saveDirectory, tenantKey } from '@/lib/admin-directory';
import { clientIp, isAllowedOrigin, rateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  const loaded = await loadDirectory(tenantKey());
  if (!loaded) return NextResponse.json({ error: 'Admin accounts could not be loaded.' }, { status: 503 });
  const cookieStore = await cookies();
  const username = adminCookieOwner(cookieStore.get(ADMIN_COOKIE)?.value) || '';
  const accounts = loaded.directory.accounts.map((account) => ({
    username: account.username,
    passkeys: account.passkeys.length,
  }));
  const mine = loaded.directory.accounts.find((account) => account.username === username);
  const passkeys = (mine?.passkeys || []).map((key) => ({ createdAt: key.createdAt }));
  return NextResponse.json({
    username,
    note: adminStoreNote(loaded.store),
    accounts,
    passkeys,
  });
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return NextResponse.json({ error: 'Invalid request' }, { status: 403 });
  const denied = await requireAdmin();
  if (denied) return denied;
  if (rateLimit(`admin-account:${clientIp(request)}`, 10, 15 * 60 * 1000)) {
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

  const normal = normalizeUsername(username);
  if (!normal) return NextResponse.json({ error: 'Use 3 to 32 letters, numbers, dots, or hyphens.' }, { status: 400 });
  if (password.length < MIN_NEW_PASSWORD || password.length > MAX_PASSWORD) {
    return NextResponse.json({ error: 'Use a password of at least 10 characters.' }, { status: 400 });
  }
  const loaded = await loadDirectory(tenantKey());
  if (!loaded) return NextResponse.json({ error: 'Admin accounts could not be loaded.' }, { status: 503 });
  const passwordHash = await hashPassword(password);
  if (!passwordHash) return NextResponse.json({ error: 'That password could not be saved.' }, { status: 400 });
  const account: AdminAccount = {
    id: randomBytes(9).toString('base64url'),
    username: normal,
    passwordHash,
    passkeys: [],
    createdAt: new Date().toISOString(),
  };
  const next = addAccount(loaded.directory, account);
  if (!next) return NextResponse.json({ error: 'That username is already in use, or the bakery is full.' }, { status: 409 });
  const saved = await saveDirectory(tenantKey(), next, loaded.store);
  if (!saved) return NextResponse.json({ error: 'The admin account could not be saved.' }, { status: 503 });
  return NextResponse.json({ ok: true, username: normal });
}
