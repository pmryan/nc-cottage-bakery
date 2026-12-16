'use client';

import { signOut } from 'next-auth/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { SiteFooter, SiteHeader, useCartCount } from '@/components/SiteChrome';
import { loadCustomerOrders, type StoredOrder } from '@/lib/customer-orders';

export function AccountOrders({ email, name }: { email: string; name?: string | null }) {
  const cartCount = useCartCount();
  const [orders, setOrders] = useState<StoredOrder[]>([]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setOrders(loadCustomerOrders(email)));
    return () => cancelAnimationFrame(frame);
  }, [email]);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg)]">
      <SiteHeader cartCount={cartCount} />
      <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6">
        <div className="mb-8 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Your Orders</h1>
            <p className="text-[var(--color-text-muted)]">Welcome back, {name || email}</p>
          </div>
          <button onClick={() => signOut({ callbackUrl: '/' })} className="text-sm underline">
            Sign out
          </button>
        </div>

        {orders.length === 0 ? (
          <div className="bg-white rounded-3xl border p-10 text-center">
            <p className="text-lg text-[#5C4636]">No orders yet.</p>
            <p className="mt-2 text-sm">Your future custom orders will appear here with status updates.</p>
            <Link href="/" className="mt-6 inline-block bg-[#5C6B57] text-white px-8 py-3 rounded-2xl">
              Start a New Order
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => (
              <div key={order.id} className="bg-white rounded-3xl border p-6">
                <div className="flex justify-between">
                  <div>
                    <div className="font-medium">Order #{order.id.slice(-6)}</div>
                    <div className="text-sm text-[#6B5F52]">{new Date(order.date).toLocaleDateString()}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-medium px-3 py-1 rounded-full bg-[#F1EBE0] inline-block">
                      {order.status}
                    </div>
                    <div className="font-semibold mt-1 tabular-nums">${order.total.toFixed(2)}</div>
                  </div>
                </div>

                <div className="mt-4 border-t pt-4 text-sm">
                  {order.items.map((item, i) => (
                    <div key={i} className="flex justify-between py-0.5">
                      <span>
                        {item.quantity}× {item.name}
                      </span>
                      <span>${item.price.toFixed(2)}</span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 text-xs text-[#6B5F52]">
                  Status updates will be sent to {email}. You can also text us for faster updates.
                </div>
              </div>
            ))}
          </div>
        )}

        <p className="mt-8 text-sm text-[var(--color-text-muted)]">
          Orders on this page are saved in this browser for {email}. They are not synced to other devices yet.
        </p>
        <div className="mt-4">
          <Link href="/" className="text-sm underline">
            Back to the menu
          </Link>
        </div>
      </div>
      <SiteFooter />
    </div>
  );
}
