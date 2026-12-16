import { NextResponse } from 'next/server';
import { auth } from './auth';
import { requireAdmin } from './admin-auth';

const MAX_OWNERS = 20;

export async function requireOwner(): Promise<NextResponse | null> {
  const adminDenied = await requireAdmin();
  if (!adminDenied) return null;

  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  if (!email) return adminDenied;

  const raw = process.env.OWNER_EMAILS || '';
  const parts = raw.split(',');
  const allow: string[] = [];
  const limit = Math.min(parts.length, MAX_OWNERS);
  for (let i = 0; i < limit; i++) {
    const value = parts[i].trim().toLowerCase();
    if (value.includes('@')) allow.push(value);
  }
  if (allow.includes(email)) return null;
  return adminDenied;
}
