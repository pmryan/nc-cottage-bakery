import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { holdDecision } from '@/lib/site-hold';

export function proxy(request: NextRequest) {
  if (holdDecision(request.nextUrl.pathname) !== 'rewrite') {
    return NextResponse.next();
  }
  const url = request.nextUrl.clone();
  url.pathname = '/building';
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
