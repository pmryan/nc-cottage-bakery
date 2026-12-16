'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { SiteFooter, SiteHeader, useCartCount } from '@/components/SiteChrome';
import { loadConfirmation, type ConfirmationRecord } from '@/lib/customer-orders';
import { profile } from '@/lib/site';

export default function ConfirmationPage() {
  const cartCount = useCartCount();
  const [order, setOrder] = useState<ConfirmationRecord | null | undefined>(undefined);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setOrder(loadConfirmation()));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader cartCount={cartCount} />
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-10 sm:px-6">
        {order === undefined ? null : order === null ? (
          <>
            <h1 className="section-title text-4xl">No confirmation in this browser</h1>
            <p className="mt-4 text-[var(--color-text-muted)]">
              If you just sent a request, it may have been on another device. You can browse the menu or sign in to see orders saved on this phone.
            </p>
            <div className="mt-6 flex gap-3">
              <Link href="/" className="btn-primary inline-flex min-h-12 items-center rounded-full px-5">Menu</Link>
              <Link href="/login" className="btn-secondary inline-flex min-h-12 items-center rounded-full px-5">Sign in</Link>
            </div>
          </>
        ) : (
          <>
            <h1 className="section-title text-4xl">Request sent</h1>
            <p className="mt-4 text-[var(--color-text-muted)]">
              {profile.name} has the request. A payment link comes next. No card was charged on this page.
            </p>
            {order.devMode ? (
              <p className="mt-3 text-sm text-[var(--color-text-muted)]">
                Square is not connected on this server, so this is a practice id ({order.id}). No charge was made.
              </p>
            ) : (
              <p className="mt-3 text-sm">Square order {order.id}</p>
            )}
            <ul className="mt-6 space-y-2 text-sm">
              {order.items.slice(0, 20).map((item, index) => (
                <li key={`${item.name}-${index}`} className="flex justify-between gap-4">
                  <span>{item.quantity} × {item.name}</span>
                  <span className="tabular-nums">${item.price.toFixed(2)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 flex justify-between font-semibold">
              <span>Estimated total</span>
              <span className="tabular-nums">${order.total.toFixed(2)}</span>
            </p>
            <p className="mt-6 text-sm text-[var(--color-text-muted)]">
              Sign in with {order.email} on this browser to keep the request on your account page. Orders are stored on this device until a shared order database is connected.
            </p>
            <div className="mt-6 flex gap-3">
              <Link href="/account" className="btn-primary inline-flex min-h-12 items-center rounded-full px-5">Your orders</Link>
              <Link href="/" className="btn-secondary inline-flex min-h-12 items-center rounded-full px-5">Back to the menu</Link>
            </div>
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
