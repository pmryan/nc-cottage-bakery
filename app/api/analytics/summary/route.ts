import { NextResponse } from 'next/server';
import { buildSummary } from '@/lib/analytics';
import { requireOwner } from '@/lib/owner-auth';

export const runtime = 'nodejs';

export async function GET() {
  const denied = await requireOwner();
  if (denied) return denied;
  return NextResponse.json(await buildSummary());
}
