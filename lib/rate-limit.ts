const buckets = new Map<string, number[]>();
const MAX_KEYS = 400;

/** Returns true when the caller is over the limit. */
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const prev = buckets.get(key) || [];
  const next: number[] = [];
  const scan = Math.min(prev.length, limit + 2);
  for (let i = 0; i < scan; i++) {
    if (now - prev[i] < windowMs) next.push(prev[i]);
  }
  if (next.length >= limit) {
    buckets.set(key, next);
    return true;
  }
  next.push(now);
  if (!buckets.has(key) && buckets.size >= MAX_KEYS) {
    const oldest = buckets.keys().next().value;
    if (oldest) buckets.delete(oldest);
  }
  buckets.set(key, next);
  return false;
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return request.headers.get('x-real-ip')?.slice(0, 64) || 'unknown';
}

export function isAllowedOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
