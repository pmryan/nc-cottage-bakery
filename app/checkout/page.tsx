'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { clearCart, loadCart, loadCustomerInfo, saveCustomerInfo } from '@/lib/cart';
import { deliveryFeeDollars, isUsableCheckoutEmail, isUsablePhone } from '@/lib/customer-validate';
import { saveConfirmation, saveCustomerOrder } from '@/lib/customer-orders';
import { estimateOrder } from '@/lib/order-estimate';
import { profile } from '@/lib/site';
import { ConfiguredItem } from '@/lib/types';
import { SiteFooter, SiteHeader, useCartCount } from '@/components/SiteChrome';
import { toast } from 'sonner';
import { TrackEvent } from '@/components/TrackEvent';

type FormState = {
  name: string;
  phone: string;
  email: string;
  eventDate: string;
  pickupOrDelivery: 'pickup' | 'delivery';
  deliveryAddress: string;
  notesToBakery: string;
};

const EMPTY: FormState = {
  name: '',
  phone: '',
  email: '',
  eventDate: '',
  pickupOrDelivery: 'pickup',
  deliveryAddress: '',
  notesToBakery: '',
};

export default function CheckoutPage() {
  const router = useRouter();
  const cartCount = useCartCount();
  const { data: session } = useSession();
  const [items, setItems] = useState<ConfiguredItem[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [justAdded, setJustAdded] = useState('');

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      toast.dismiss();
      try {
        const note = sessionStorage.getItem('bakery-just-added') || '';
        if (note) {
          setJustAdded(note);
          sessionStorage.removeItem('bakery-just-added');
        }
      } catch {
        // no note
      }
      setItems(loadCart().items);
      const saved = loadCustomerInfo();
      setForm((current) => ({
        ...current,
        name: saved.name || '',
        phone: saved.phone || '',
        email: session?.user?.email || saved.email || '',
        eventDate: saved.eventDate || '',
        pickupOrDelivery: saved.pickupOrDelivery || 'pickup',
        deliveryAddress: saved.deliveryAddress || '',
        notesToBakery: saved.notesToBakery || '',
      }));
    });
    return () => cancelAnimationFrame(frame);
  }, [session?.user?.email]);

  const subtotal = sumItems(items);
  const estimate = estimateOrder(subtotal, form.pickupOrDelivery);
  const fee = deliveryFeeDollars();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const problem = validateCheckout(form, items.length);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError('');
    saveCustomerInfo(form);
    const response = await fetch('/api/square/create-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cartItems: items, customer: customerPayload(form) }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setBusy(false);
      setError(typeof data.error === 'string' ? data.error : 'The order request did not go through. Your cart is still here.');
      return;
    }
    const orderId = typeof data.orderId === 'string' ? data.orderId : 'DEV-local';
    const devMode = Boolean(data.devMode);
    const record = {
      id: orderId,
      date: new Date().toISOString(),
      items: items.slice(0, 20).map((item) => ({
        name: item.menuItemName,
        quantity: item.quantity,
        price: item.calculatedPrice,
        menuItemId: item.menuItemId,
      })),
      status: 'Pending review' as const,
      total: estimate.total,
      email: form.email.trim(),
      eventDate: form.eventDate || undefined,
      devMode,
    };
    saveConfirmation(record);
    if (session?.user?.email && session.user.email.toLowerCase() === form.email.trim().toLowerCase()) {
      saveCustomerOrder(record);
    }
    clearCart();
    router.push('/order/confirmation');
  }

  return (
    <div className="flex min-h-screen flex-col">
      <TrackEvent type="checkout_start" path="/checkout" />
      <SiteHeader cartCount={cartCount} />
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="section-title text-4xl">Checkout</h1>
        <p className="mt-3 text-[var(--color-text-muted)]">
          This sends an order request to {profile.name}. A payment link follows. This page does not charge a card.
        </p>
        {justAdded ? (
          <p className="mt-4 text-sm text-[var(--color-primary)]">{justAdded} added to cart.</p>
        ) : null}
        {items.length === 0 ? (
          <div className="mt-8">
            <p>Your cart is empty.</p>
            <Link href="/" className="btn-primary mt-4 inline-flex min-h-12 items-center rounded-full px-5">
              Browse the menu
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-8 space-y-5" noValidate>
            <Field label="Full name" value={form.name} onChange={(name) => setForm({ ...form, name })} />
            <Field label="Phone" value={form.phone} onChange={(phone) => setForm({ ...form, phone })} inputMode="tel" />
            <Field label="Email" value={form.email} onChange={(email) => setForm({ ...form, email })} type="email" />
            <label className="block text-sm">
              Needed by (optional)
              <input
                type="date"
                className="mt-1 w-full rounded-xl px-4 py-3"
                value={form.eventDate}
                onChange={(event) => setForm({ ...form, eventDate: event.target.value })}
              />
            </label>
            <fieldset>
              <legend className="text-sm">How should we get this to you?</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <Choice
                  checked={form.pickupOrDelivery === 'pickup'}
                  onSelect={() => setForm({ ...form, pickupOrDelivery: 'pickup' })}
                  title="Pickup"
                  detail={profile.pickupAddress}
                />
                <Choice
                  checked={form.pickupOrDelivery === 'delivery'}
                  onSelect={() => setForm({ ...form, pickupOrDelivery: 'delivery' })}
                  title="Delivery"
                  detail={fee > 0 ? `+$${fee.toFixed(0)}` : 'No delivery fee'}
                />
              </div>
            </fieldset>
            {form.pickupOrDelivery === 'delivery' ? (
              <label className="block text-sm">
                Delivery address
                <textarea
                  className="mt-1 w-full rounded-xl px-4 py-3"
                  value={form.deliveryAddress}
                  onChange={(event) => setForm({ ...form, deliveryAddress: event.target.value })}
                />
              </label>
            ) : null}
            <label className="block text-sm">
              Note for the bakery (optional)
              <textarea
                className="mt-1 w-full rounded-xl px-4 py-3"
                value={form.notesToBakery}
                onChange={(event) => setForm({ ...form, notesToBakery: event.target.value })}
              />
            </label>
            <Totals estimate={estimate} />
            {error ? <p className="text-sm text-red-700">{error}</p> : null}
            <button type="submit" disabled={busy} className="btn-primary min-h-14 w-full rounded-full text-base font-semibold disabled:opacity-60">
              {busy ? 'Sending request…' : `Send request — $${estimate.total.toFixed(2)}`}
            </button>
          </form>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}

function sumItems(items: ConfiguredItem[]): number {
  let total = 0;
  const limit = Math.min(items.length, 40);
  for (let i = 0; i < limit; i++) total += items[i].calculatedPrice || 0;
  return total;
}

function validateCheckout(form: FormState, count: number): string {
  if (count < 1) return 'Your cart is empty.';
  if (!form.name.trim()) return 'Add your name.';
  if (!isUsablePhone(form.phone)) return 'Add a real phone number.';
  if (!isUsableCheckoutEmail(form.email)) return 'Add a valid email.';
  if (form.pickupOrDelivery === 'delivery' && form.deliveryAddress.trim().length < 6) {
    return 'Add a delivery address.';
  }
  return '';
}

function customerPayload(form: FormState) {
  return {
    name: form.name.trim(),
    phone: form.phone.trim(),
    email: form.email.trim(),
    eventDate: form.eventDate || undefined,
    pickupOrDelivery: form.pickupOrDelivery,
    deliveryAddress: form.pickupOrDelivery === 'delivery' ? form.deliveryAddress.trim() : undefined,
    notesToBakery: form.notesToBakery.trim() || undefined,
  };
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  inputMode?: 'tel';
}) {
  return (
    <label className="block text-sm">
      {label}
      <input
        type={type}
        inputMode={inputMode}
        className="mt-1 w-full rounded-xl px-4 py-3"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function Choice({
  checked,
  onSelect,
  title,
  detail,
}: {
  checked: boolean;
  onSelect: () => void;
  title: string;
  detail: string;
}) {
  return (
    <label className={`block cursor-pointer rounded-2xl px-4 py-3 ${checked ? 'bg-[var(--color-bg-alt)]' : ''}`}>
      <input type="radio" className="sr-only" checked={checked} onChange={onSelect} />
      <span className="block font-medium">{title}</span>
      <span className="text-sm text-[var(--color-text-muted)]">{detail}</span>
    </label>
  );
}

function Totals({ estimate }: { estimate: ReturnType<typeof estimateOrder> }) {
  return (
    <div className="space-y-1 text-sm">
      <Row label="Items" value={estimate.subtotal} />
      {estimate.delivery > 0 ? <Row label="Delivery" value={estimate.delivery} /> : null}
      {estimate.tax > 0 ? <Row label={estimate.taxLabel} value={estimate.tax} /> : null}
      <div className="flex justify-between pt-2 text-base font-semibold">
        <span>Estimated total</span>
        <span className="tabular-nums">${estimate.total.toFixed(2)}</span>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between text-[var(--color-text-muted)]">
      <span>{label}</span>
      <span className="tabular-nums">${value.toFixed(2)}</span>
    </div>
  );
}
