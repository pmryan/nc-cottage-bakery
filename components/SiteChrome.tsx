'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ShoppingCart, User } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { loadCart } from '@/lib/cart';
import { bakeryName, brandEmoji, profile } from '@/lib/site';

export function useCartCount(): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const read = () => {
      const cart = loadCart();
      let total = 0;
      const limit = Math.min(cart.items.length, 40);
      for (let i = 0; i < limit; i++) total += cart.items[i].quantity || 0;
      setCount(total);
    };
    const frame = requestAnimationFrame(read);
    window.addEventListener('bakery-cart', read);
    window.addEventListener('storage', read);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('bakery-cart', read);
      window.removeEventListener('storage', read);
    };
  }, []);
  return count;
}

export function SiteHeader({
  cartCount,
  onCart,
}: {
  cartCount: number;
  onCart?: () => void;
}) {
  const { data: session } = useSession();
  const cartLabel = cartCount > 0 ? `Cart (${cartCount})` : 'Cart';
  const cartClass =
    'inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--color-primary)] px-4 text-sm font-medium text-white';

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--color-border)] bg-[var(--color-bg)]">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex min-w-0 flex-1 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary)] text-lg text-white">
            {brandEmoji()}
          </span>
          <span className="font-semibold leading-tight text-[var(--color-text)]">{bakeryName()}</span>
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          {profile.mainSiteUrl ? (
            <a
              href={profile.mainSiteUrl}
              className="hidden min-h-11 items-center rounded-full px-3 text-sm text-[var(--color-text-muted)] md:inline-flex"
            >
              {profile.mainSiteLabel}
            </a>
          ) : null}
          {session ? (
            <Link href="/account" className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm">
              <User className="h-4 w-4" />
              Account
            </Link>
          ) : (
            <Link href="/login" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-3 text-sm">
              Sign in
            </Link>
          )}
          {onCart ? (
            <button type="button" onClick={onCart} className={cartClass}>
              <ShoppingCart className="h-4 w-4" />
              {cartLabel}
            </button>
          ) : (
            <Link href={cartCount > 0 ? '/checkout' : '/'} className={cartClass}>
              <ShoppingCart className="h-4 w-4" />
              {cartLabel}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const questions = profile.phone && profile.email
    ? `Questions? Call ${profile.phone} or email ${profile.email}.`
    : profile.phone
      ? `Questions? Call ${profile.phone}.`
      : profile.email
        ? `Questions? Email ${profile.email}.`
        : '';

  return (
    <footer className="mt-auto border-t border-[var(--color-border)] bg-[var(--color-text)] py-10 text-[var(--color-bg)]">
      <div className="mx-auto max-w-5xl px-4 text-sm sm:px-6">
        <div className="font-semibold">{bakeryName()}</div>
        <p className="mt-2 max-w-xl text-[var(--color-bg-alt)]">
          {profile.pickupAddress}
          {profile.location ? ` · ${profile.location}` : ''}
        </p>
        <p className="mt-4 max-w-xl text-[var(--color-bg-alt)]">
          Made with care in a home kitchen.{questions ? ` ${questions}` : ''}
        </p>
      </div>
    </footer>
  );
}
