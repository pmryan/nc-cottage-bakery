/**
 * Public visitors see a build-in-progress page while the shop is held.
 * SITE_BUILD_IN_PROGRESS=on forces the hold. =off shows the shop.
 * When the variable is unset, the hold is on only for Vercel production.
 * That keeps an existing production hold in place. A new bakery sets =off
 * when the owner wants the shop public.
 */

const OPEN_PREFIXES = ['/admin', '/login', '/account', '/api', '/building', '/analytics'];
const SHOP_EXACT = new Set(['/', '/menu', '/checkout']);
const SHOP_PREFIXES = ['/order'];

export function isSiteHoldEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const flag = env.SITE_BUILD_IN_PROGRESS?.trim().toLowerCase();
  if (flag === 'off' || flag === 'false' || flag === '0') return false;
  if (flag === 'on' || flag === 'true' || flag === '1') return true;
  return env.VERCEL_ENV === 'production';
}

export function isOpenDuringHold(pathname: string): boolean {
  const limit = OPEN_PREFIXES.length;
  for (let i = 0; i < limit; i++) {
    const prefix = OPEN_PREFIXES[i];
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return true;
  }
  return false;
}

export function isShopPath(pathname: string): boolean {
  if (SHOP_EXACT.has(pathname)) return true;
  const limit = SHOP_PREFIXES.length;
  for (let i = 0; i < limit; i++) {
    const prefix = SHOP_PREFIXES[i];
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return true;
  }
  return false;
}

/** rewrite = hold page. allow = real route, including Next's 404 for unknown paths. */
export function holdDecision(
  pathname: string,
  env: Record<string, string | undefined> = process.env,
): 'allow' | 'rewrite' {
  if (!isSiteHoldEnabled(env)) return 'allow';
  if (isOpenDuringHold(pathname)) return 'allow';
  if (isShopPath(pathname)) return 'rewrite';
  return 'allow';
}
