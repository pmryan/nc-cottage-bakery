import { NextResponse } from 'next/server';
import { getSecret } from '@/lib/secrets';
import { bakeryOwners } from '@/lib/site';

export const runtime = 'nodejs';

export async function GET() {
  const owners = bakeryOwners().map((owner) => ({
    id: owner.id,
    name: owner.name,
    ready: Boolean(getSecret(`OWNER_PASSWORD_${owner.id.toUpperCase()}`)),
  }));
  return NextResponse.json({ owners });
}
