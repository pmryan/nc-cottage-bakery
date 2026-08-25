'use client';

import { ordersStorageKey } from '@/lib/site';
import { signOut } from 'next-auth/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

interface StoredOrder {
  id: string;
  date: string;
  items: Array<{ name: string; quantity: number; price: number }>;
  status: 'Pending Review' | 'Confirmed' | 'In Production' | 'Ready for Pickup' | 'Completed' | 'Cancelled';
  total: number;
}

export function AccountOrders({ email, name }: { email: string; name?: string | null }) {
  const [orders, setOrders] = useState<StoredOrder[]>([]);

  useEffect(() => {
    const key = ordersStorageKey(email);
    const saved = localStorage.getItem(key);
    if (saved) {
      try {
        setOrders(JSON.parse(saved));
      } catch {
        setOrders([]);
      }
    }
  }, [email]);

  return (
    <div className="min-h-screen bg-[#F8F4EC]">
      <div className="max-w-4xl mx-auto px-6 py-10">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Your Orders</h1>
            <p className="text-[#5C4636]">Welcome back, {name || email}</p>
          </div>
          <button onClick={() => signOut({ callbackUrl: '/' })} className="text-sm underline text-[#5C6B57]">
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

        <div className="mt-8 text-center">
          <Link href="/" className="text-sm text-[#5C6B57] underline">
            ← Back to custom menu
          </Link>
        </div>
      </div>
    </div>
  );
}
