'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import menuConfig, { getActiveMenuConfig } from '@/lib/menu-config';
import { MenuConfig, MenuItem, ConfiguredItem } from '@/lib/types';
import { loadCart } from '@/lib/cart';
import { profile } from '@/lib/site';
import { ProductCard } from '@/components/ProductCard';
import { ConfiguratorModal } from '@/components/ConfiguratorModal';
import { CartDrawer } from '@/components/CartDrawer';
import { SiteFooter, SiteHeader, useCartCount } from '@/components/SiteChrome';
import { TrackEvent } from '@/components/TrackEvent';

export default function ShopPage() {
  const router = useRouter();
  const cartCount = useCartCount();
  const [menu, setMenu] = useState<MenuConfig>(() => menuConfig);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [editing, setEditing] = useState<ConfiguredItem | undefined>();
  const [cartOpen, setCartOpen] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setMenu(getActiveMenuConfig()));
    return () => cancelAnimationFrame(frame);
  }, []);

  const openItem = useCallback((item: MenuItem) => {
    setEditing(undefined);
    setSelectedItem(item);
    fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'item_view', path: '/', itemId: item.id, itemName: item.name }),
      keepalive: true,
    }).catch(() => undefined);
  }, []);

  const openEdit = useCallback((cartItem: ConfiguredItem) => {
    const menuItem = menu.items.find((item) => item.id === cartItem.menuItemId);
    if (!menuItem) return;
    setEditing(cartItem);
    setSelectedItem(menuItem);
  }, [menu.items]);

  const visible = menu.items.filter((item) => item.visible !== false).slice(0, 60);
  const categories: { name: string; items: MenuItem[] }[] = [];
  for (let i = 0; i < visible.length; i++) {
    const item = visible[i];
    const found = categories.find((group) => group.name === item.category);
    if (found) found.items.push(item);
    else categories.push({ name: item.category, items: [item] });
  }

  return (
    <div className="flex min-h-screen flex-col">
      <TrackEvent type="page_view" path="/" />
      <SiteHeader cartCount={cartCount} onCart={() => setCartOpen(true)} />
      <ContactStrip />
      <section className="bg-[var(--color-bg-alt)]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <h1 className="section-title max-w-3xl text-5xl leading-none text-[var(--color-text)] sm:text-7xl">
            {profile.name}
          </h1>
          <p className="mt-4 max-w-xl text-xl text-[var(--color-text-muted)]">{profile.tagline}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a href="#menu" className="btn-primary inline-flex min-h-12 items-center justify-center rounded-full px-6 font-medium">
              Browse the menu
            </a>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="btn-secondary inline-flex min-h-12 items-center justify-center rounded-full px-6"
            >
              {cartCount > 0 ? `Cart (${cartCount})` : 'Cart'}
            </button>
          </div>
          <p className="mt-6 text-sm text-[var(--color-text-muted)]">
            Most custom orders need a few days of notice. Nothing is charged until we send a payment link.
          </p>
        </div>
      </section>
      <p className="mx-auto max-w-3xl px-4 py-6 text-center text-sm leading-relaxed text-[var(--color-text-muted)] sm:px-6">
        {profile.cottageLawNotice}
      </p>
      <main id="menu" className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        <h2 className="section-title text-4xl text-[var(--color-text)]">Menu</h2>
        {categories.map((group) => (
          <section key={group.name} className="mt-10">
            <h3 className="text-lg font-medium text-[var(--color-text)]">{group.name}</h3>
            <div className="mt-4 grid gap-10 md:grid-cols-2">
              {group.items.map((item) => (
                <ProductCard key={item.id} item={item} onCustomize={openItem} />
              ))}
            </div>
          </section>
        ))}
        {profile.email ? (
          <p className="mt-12 text-[var(--color-text-muted)]">
            Need something that is not listed? Email {profile.email}.
          </p>
        ) : null}
      </main>
      <SiteFooter />
      <ConfiguratorModal
        item={selectedItem}
        existingCartItem={editing}
        onClose={() => {
          setSelectedItem(null);
          setEditing(undefined);
        }}
        onAddedToCart={() => undefined}
      />
      <CartDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        onEditItem={openEdit}
        onCheckout={() => {
          setCartOpen(false);
          if (loadCart().items.length === 0) return;
          router.push('/checkout');
        }}
      />
    </div>
  );
}

function ContactStrip() {
  if (!profile.location && !profile.phone && !profile.email) return null;
  return (
    <div className="border-b border-[var(--color-border)]">
      <div className="mx-auto flex max-w-6xl flex-wrap gap-x-4 gap-y-1 px-4 py-3 text-sm text-[var(--color-text-muted)] sm:px-6">
        {profile.location ? <span>{profile.location}</span> : null}
        {profile.phone ? <a href={`tel:${profile.phone}`}>{profile.phone}</a> : null}
        {profile.email ? <a href={`mailto:${profile.email}`}>{profile.email}</a> : null}
      </div>
    </div>
  );
}
