'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { ShoppingCart, Calendar, MapPin, Phone, Mail, User } from 'lucide-react';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import menuConfig, { getActiveMenuConfig } from '@/lib/menu-config';
import { ProductCard } from '@/components/ProductCard';
import { ConfiguratorModal } from '@/components/ConfiguratorModal';
import { CartDrawer } from '@/components/CartDrawer';
import { MenuItem, ConfiguredItem, MenuConfig } from '@/lib/types';
import { loadCart } from '@/lib/cart';
import { bakeryName, brandEmoji, ordersStorageKey } from '@/lib/site';
import { toast } from 'sonner';
import { clientDebug } from '@/lib/debug-log';
import { deliveryFeeDollars, isUsableCheckoutEmail, isUsablePhone } from '@/lib/customer-validate';

// ═════════════════════════════════════════════════════════════════════════════
// Link back to your main site (Square Online, marketing site, etc.)
// Set NEXT_PUBLIC_MAIN_SITE_URL and NEXT_PUBLIC_MAIN_SITE_LABEL in .env.local
// or your hosting platform. Defaults are safe placeholders.
// ═════════════════════════════════════════════════════════════════════════════
const MAIN_SITE_URL =
  process.env.NEXT_PUBLIC_MAIN_SITE_URL || "https://your-main-site.example.com";
const MAIN_SITE_LABEL =
  process.env.NEXT_PUBLIC_MAIN_SITE_LABEL || "Back to our main site";

export default function CottageBakeryHome() {
  const { data: session } = useSession();
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [editingCartItem, setEditingCartItem] = useState<ConfiguredItem | undefined>();
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cartCount, setCartCount] = useState(0);

  // Use React state + useEffect for the menu config so that server render and
  // first client render always match (avoids hydration mismatches from the
  // previous `if (typeof window)` + localStorage branch in getActiveMenuConfig).
  // Admin overrides (if any) are applied after mount for live preview.
  const [activeMenu, setActiveMenu] = useState<MenuConfig>(() => menuConfig);

  useEffect(() => {
    setActiveMenu(getActiveMenuConfig());
  }, []);

  // Control debug UI (force button + live log panel) via env.
  // In "preprod" or production we hide the debugging aids that were added for
  // diagnosing mobile touch/scroll issues.
  const showDebug =
    process.env.NEXT_PUBLIC_APP_ENV !== 'preprod' &&
    process.env.NODE_ENV !== 'production';

  // Refs so global/document listeners always see the freshest functions + item list
  // (avoids any stale closure problems on rapid re-renders or effect re-subscribes).
  // IMPORTANT: initialize without referencing later consts (temporal dead zone).
  const openConfiguratorRef = useRef<((item: MenuItem) => void) | null>(null);
  const visibleItemsRef = useRef<MenuItem[]>([]);

  // Refresh cart count whenever cart changes
  function refreshCartCount() {
    const cart = loadCart();
    const count = cart.items.reduce((sum, i) => sum + i.quantity, 0);
    setCartCount(count);
  }

  const openConfigurator = useCallback((item: MenuItem) => {
    clientDebug('openConfigurator called for ' + item.name);
    setEditingCartItem(undefined);
    setSelectedItem(item);
  }, []);

  // Keep refs fresh on every render (safe because this runs after the const declarations above)
  openConfiguratorRef.current = openConfigurator;

  const openEditConfigurator = useCallback((cartItem: ConfiguredItem) => {
    const menuItem = activeMenu.items.find((i) => i.id === cartItem.menuItemId);
    if (!menuItem) {
      toast.error('This menu item no longer exists');
      return;
    }
    setEditingCartItem(cartItem);
    setSelectedItem(menuItem);
  }, [activeMenu.items]);

  const closeConfigurator = useCallback(() => {
    setSelectedItem(null);
    setEditingCartItem(undefined);
    refreshCartCount();
  }, []);

  function handleItemAdded() {
    refreshCartCount();
    // Small delay so user sees the toast before we could auto-open cart
    setTimeout(() => {
      // Optionally auto-open cart after first add — disabled for now to avoid jarring UX
    }, 600);
  }

  const openCart = useCallback(() => {
    clientDebug('openCart called');
    refreshCartCount();
    setIsCartOpen(true);
  }, []);

  // Visible debug panel for mobile testing (no need for Safari Web Inspector)
  function debugLog(msg: string) {
    console.log(msg);
    const panel = document.getElementById('debug-panel');
    if (panel) {
      const line = document.createElement('div');
      line.textContent = new Date().toLocaleTimeString() + ': ' + msg;
      panel.appendChild(line);
      panel.scrollTop = panel.scrollHeight;
    }
  }
  useEffect(() => {
    if (!showDebug) return;
    (window as any).debugLog = debugLog;
    return () => {
      delete (window as any).debugLog;
    };
  }, [showDebug]);

  function handleCheckout() {
    setIsCartOpen(false);
    // For now we navigate to a checkout section on the same page.
    // In a real app you could route to /checkout
    const checkoutEl = document.getElementById('checkout');
    if (checkoutEl) {
      checkoutEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      // fallback
      window.location.hash = 'checkout';
    }
  }

  // Only show items that are visible (or don't have the field = visible by default)
  const visibleItems = activeMenu.items.filter(item => item.visible !== false);
  visibleItemsRef.current = visibleItems;

  // Group items by category for nice sections
  const itemsByCategory = visibleItems.reduce<Record<string, MenuItem[]>>((acc, item) => {
    acc[item.category] = acc[item.category] || [];
    acc[item.category].push(item);
    return acc;
  }, {});

  // Global capture-phase safety net (for explicit action buttons only).
  // Requires a real tap. If the user starts scrolling while their finger is on the button ("grabbing by accident"),
  // the gesture must only scroll — never open the modal. We use a generous 30px slop + re-measure from the end event.
  useEffect(() => {
    let startX = 0;
    let startY = 0;

    const SLIP_THRESHOLD = 30;

    const recordStart = (e: Event) => {
      const t = (e as TouchEvent).touches?.[0] || (e as PointerEvent);
      startX = (t as any).clientX || 0;
      startY = (t as any).clientY || 0;
    };

    const handler = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const el = target.closest('[data-customize-id]') as HTMLElement | null;
      if (!el) return;

      const id = el.getAttribute('data-customize-id');
      if (!id) return;

      const item = (visibleItemsRef.current || []).find((i: MenuItem) => i.id === id);
      if (!item) return;

      // Re-measure from the end event coordinates. This is the key guard for "started scrolling while touching the button".
      let endX = 0;
      let endY = 0;
      const t = (e as TouchEvent).changedTouches?.[0] || (e as PointerEvent);
      endX = (t as any).clientX || 0;
      endY = (t as any).clientY || 0;
      if (Math.abs(endX - startX) > SLIP_THRESHOLD || Math.abs(endY - startY) > SLIP_THRESHOLD) {
        return;
      }

      clientDebug(`GLOBAL-SAFETY-NET fired for ${item.name} (source: ${e.type})`);

      if (e.type === 'touchend' || e.type === 'pointerup') {
        (e as any).preventDefault?.();
      }
      (e as any).stopPropagation?.();

      openConfiguratorRef.current?.(item);
    };

    // If the gesture is cancelled by the platform (scroll takeover), force the next potential end to see a huge delta.
    const forceSlip = () => {
      startX = -99999;
      startY = -99999;
    };

    const capturePassive = { capture: true, passive: true } as AddEventListenerOptions;
    const captureNonPassive = { capture: true, passive: false } as AddEventListenerOptions;

    document.addEventListener('pointerdown', recordStart, capturePassive);
    document.addEventListener('touchstart', recordStart, capturePassive);
    document.addEventListener('pointercancel', forceSlip, capturePassive);
    document.addEventListener('touchcancel', forceSlip, capturePassive);
    document.addEventListener('pointerup', handler, captureNonPassive);
    document.addEventListener('touchend', handler, captureNonPassive);
    document.addEventListener('click', handler, { capture: true });

    return () => {
      document.removeEventListener('pointerdown', recordStart, true);
      document.removeEventListener('touchstart', recordStart, true);
      document.removeEventListener('pointercancel', forceSlip, true);
      document.removeEventListener('touchcancel', forceSlip, true);
      document.removeEventListener('pointerup', handler, true);
      document.removeEventListener('touchend', handler, true);
      document.removeEventListener('click', handler, true);
    };
  }, []);  // empty deps: the handler reads from refs only

  // RAW EVENT SNIFFER — completely independent of ProductCard / buttons / safety net.
  // Every single pointer, touch or click anywhere on the page will produce a bright YELLOW line here.
  // This tells us immediately whether the iPhone browser is delivering touch events to JS at all.
  // Only runs when debug UI is enabled (not in preprod/production).
  useEffect(() => {
    if (!showDebug) return;

    const panelId = 'debug-panel';
    const makeLine = (text: string, color = '#ff0') => {
      const p = document.getElementById(panelId);
      if (!p) return;
      const line = document.createElement('div');
      line.style.color = color;
      line.style.fontSize = '10px';
      line.textContent = new Date().toLocaleTimeString() + ' ' + text;
      p.appendChild(line);
      p.scrollTop = p.scrollHeight;
    };

    const rawHandler = (e: Event) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;

      // Find the nearest interesting ancestor for context
      const card = t.closest('[data-customize-id]');
      const cid = card ? card.getAttribute('data-customize-id') : null;

      const tag = t.tagName.toLowerCase();
      const cls = (t.className || '').toString().slice(0, 50).replace(/\s+/g, ' ');
      const info = `${e.type} → <${tag} ${cid ? 'data-cid='+cid : ''} class="${cls}">`;

      console.log('[RAW]', info, t);
      makeLine('RAW ' + info, '#ff0');

      // Also surface the very last raw target in a dedicated easy-to-read spot
      const last = document.getElementById('debug-last-raw');
      if (last) last.textContent = info;
    };

    const passiveOpts = { capture: true, passive: true } as AddEventListenerOptions;
    const nonPassive = { capture: true, passive: false } as AddEventListenerOptions;

    // We listen on both capture and bubble + multiple event types
    document.addEventListener('pointerdown', rawHandler, passiveOpts);
    document.addEventListener('pointerup', rawHandler, nonPassive);
    document.addEventListener('touchstart', rawHandler, passiveOpts);
    document.addEventListener('touchend', rawHandler, nonPassive);
    document.addEventListener('click', rawHandler, { capture: true });

    // Seed an initial message so user sees the panel is alive
    setTimeout(() => {
      makeLine('— sniffer ready — tap cards or the big 🔧 button —', '#0af');
    }, 800);

    return () => {
      document.removeEventListener('pointerdown', rawHandler, true);
      document.removeEventListener('pointerup', rawHandler, true);
      document.removeEventListener('touchstart', rawHandler, true);
      document.removeEventListener('touchend', rawHandler, true);
      document.removeEventListener('click', rawHandler, true);
    };
  }, [showDebug]);

  // Expose helpers for manual testing from console (if user ever gets Web Inspector).
  // All window access must be inside effects or guarded so the component can render on the server.
  // Skipped entirely in preprod/production.
  useEffect(() => {
    if (!showDebug) return;

    (window as any).__forceOpenFirst = () => {
      const first = visibleItemsRef.current[0];
      if (first && openConfiguratorRef.current) {
        openConfiguratorRef.current(first);
      }
    };
    (window as any).__debugLog = (m: string) => (window as any).debugLog?.(m);

    // Expose refs for advanced on-device debugging (only runs in browser)
    (window as any).openConfiguratorRef = openConfiguratorRef;
    (window as any).visibleItemsRef = visibleItemsRef;
  }, [showDebug]);

  return (
    <div className="min-h-screen">
      {/* Branded Header + Bridge to main site */}
      <header className="sticky top-0 z-40 border-b border-[#D4C5B0] bg-[#F8F4EC]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#5C6B57] text-white text-xl">{brandEmoji()}</div>
            <div>
              <div className="font-semibold tracking-tight text-[#2F2A25]">{activeMenu.bakeryName}</div>
              <div className="text-[10px] uppercase tracking-[1.5px] text-[#6B5646] -mt-0.5">Custom Order Builder</div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a
              href={MAIN_SITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden items-center gap-2 rounded-full border border-[#D4C5B0] px-4 py-1.5 text-sm text-[#5C4636] transition hover:bg-white md:flex"
            >
              ← {MAIN_SITE_LABEL}
            </a>
            {/* Owner-only editor link. Visible in dev/preprod; for production deploys either
                bookmark /admin directly or remove this link (or protect /admin behind NextAuth roles). */}
            {process.env.NEXT_PUBLIC_APP_ENV !== 'production' && (
              <a href="/admin" className="text-[10px] text-[#6B5F52] hover:text-[#5C6B57] underline hidden md:block">Edit Menu</a>
            )}

            {session ? (
              <Link href="/account" className="flex items-center gap-1.5 text-sm px-3 py-2 rounded-full border border-[#D4C5B0] hover:bg-white whitespace-nowrap min-h-[44px]">
                <User className="h-4 w-4" /> Account
              </Link>
            ) : (
              <Link href="/login" className="flex items-center text-sm px-3 py-2 rounded-full border border-[#D4C5B0] hover:bg-white whitespace-nowrap min-h-[44px]">Sign in</Link>
            )}

            <button
              type="button"
              onClick={openCart}
              onTouchStart={(e) => { e.preventDefault(); e.stopPropagation(); openCart(); }}
              onTouchEnd={(e) => { e.preventDefault(); e.stopPropagation(); openCart(); }}
              onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); openCart(); }}
              className="flex items-center gap-2 rounded-full bg-[#5C6B57] px-5 py-2 text-sm font-medium text-white transition hover:bg-[#4A5D4F] touch-manipulation min-h-[44px] active:bg-[#4A5D4F] select-none"
              style={{ WebkitTapHighlightColor: 'transparent' }}
            >
              <ShoppingCart className="h-4 w-4" />
              Cart {cartCount > 0 && <span className="tabular-nums">({cartCount})</span>}
            </button>
          </div>
        </div>
      </header>

      {/* Trust + Contact bar */}
      <div className="border-b border-[#E8DFD3] bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-3 text-xs text-[#6B5646]">
          <div className="flex items-center gap-5">
            <div className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5" /> {activeMenu.location}
            </div>
            <div className="hidden sm:block">•</div>
            <div className="hidden sm:block">Home kitchen • NC Cottage Law</div>
          </div>
          <div className="flex items-center gap-4">
            <a href={`tel:${activeMenu.contactPhone}`} className="flex items-center gap-1.5 hover:text-[#5C6B57]">
              <Phone className="h-3.5 w-3.5" /> {activeMenu.contactPhone}
            </a>
            <a href={`mailto:${activeMenu.contactEmail}`} className="flex items-center gap-1.5 hover:text-[#5C6B57]">
              <Mail className="h-3.5 w-3.5" /> {activeMenu.contactEmail}
            </a>
          </div>
        </div>
      </div>

      {/* Hero */}
      <header className="border-b border-[#D4C5B0] bg-[#F1EBE0]">
        <div className="mx-auto max-w-6xl px-6 pb-14 pt-16">
          <div className="max-w-3xl">
            <div className="inline-block rounded-full bg-[#5C6B57] px-4 py-1 text-xs font-medium tracking-[2px] text-white">
              NORTH CAROLINA COTTAGE BAKERY
            </div>
            <h1 className="section-title mt-4 text-7xl leading-[0.92] tracking-[-0.04em] text-balance text-[#2F2A25]">
              {activeMenu.bakeryName}
            </h1>
            <p className="mt-5 max-w-lg text-2xl tracking-tight text-[#4A4036]">
              {activeMenu.tagline}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                onClick={() => document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' })}
                className="btn-primary flex h-14 items-center justify-center rounded-2xl px-10 text-base font-semibold"
              >
                Browse Custom Menu
              </button>
              <button
                type="button"
                onClick={openCart}
                onTouchStart={(e) => { e.preventDefault(); e.stopPropagation(); openCart(); }}
                onTouchEnd={(e) => { e.preventDefault(); e.stopPropagation(); openCart(); }}
                onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); openCart(); }}
                className="btn-secondary flex h-14 items-center gap-3 rounded-2xl px-7 text-base font-medium touch-manipulation min-h-[56px] active:bg-[#E8DFD3] select-none"
                style={{ WebkitTapHighlightColor: 'transparent' }}
              >
                <ShoppingCart className="h-5 w-5" />
                View Cart {cartCount > 0 && <span className="tabular-nums">({cartCount})</span>}
              </button>
            </div>

            <div className="mt-6 flex items-center gap-2 text-sm text-[#5C4636]">
              <Calendar className="h-4 w-4" />
              Most custom orders need 3–7 business days notice
            </div>
          </div>
        </div>
      </header>

      {/* Cottage Law Notice — prominent but friendly */}
      <div className="border-b border-[#D4C5B0] bg-[#F8F4EC] py-4">
        <div className="mx-auto max-w-5xl px-6 text-center text-sm leading-relaxed text-[#5C4636]">
          {activeMenu.cottageLawNotice}
          <span className="mx-2 text-[#5C6B57]">•</span>
          We are happy to discuss dietary needs and will always prioritize safety.
        </div>
      </div>

      {/* Menu */}
      <div id="menu" className="mx-auto max-w-6xl px-6 py-16">
        <div className="mb-10 flex items-end justify-between">
          <div>
            <div className="text-xs uppercase tracking-[3px] text-[#5C6B57]">FROM OUR KITCHEN</div>
            <h2 className="section-title text-5xl tracking-[-0.03em] text-[#2F2A25]">Custom Menu</h2>
          </div>
          <button
            type="button"
            onClick={openCart}
            onTouchStart={(e) => { e.preventDefault(); e.stopPropagation(); openCart(); }}
            onTouchEnd={(e) => { e.preventDefault(); e.stopPropagation(); openCart(); }}
            onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); openCart(); }}
            className="hidden items-center gap-2 rounded-full border border-[#D4C5B0] px-5 py-2 text-sm font-medium transition hover:bg-white md:flex touch-manipulation min-h-[44px] active:bg-[#F1EBE0] select-none"
            style={{ WebkitTapHighlightColor: 'transparent' }}
          >
            <ShoppingCart className="h-4 w-4" /> Cart ({cartCount})
          </button>
        </div>

        {/* DEBUG: Big obvious tap target that completely bypasses ProductCard.
            Use this on iPhone Chrome/Safari to prove whether ANY call to openConfigurator works.
            If this opens the sheet but the real Customize buttons still just jiggle, the problem is isolated to the card hit areas. */}
        {showDebug && visibleItems.length > 0 && (
          <div className="mb-6">
            <button
              type="button"
              data-customize-id={visibleItems[0].id}
              onClick={() => openConfigurator(visibleItems[0])}
              onTouchStart={(e) => { e.preventDefault(); e.stopPropagation(); openConfigurator(visibleItems[0]); }}
              onTouchEnd={(e) => { e.preventDefault(); e.stopPropagation(); openConfigurator(visibleItems[0]); }}
              onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); openConfigurator(visibleItems[0]); }}
              className="w-full rounded-2xl border-2 border-dashed border-[#5C6B57] bg-[#F8F4EC] px-6 py-4 text-base font-semibold text-[#5C6B57] active:bg-white touch-manipulation min-h-[60px] select-none"
              style={{ WebkitTapHighlightColor: 'transparent' }}
            >
              🔧 DEBUG: Force-open first menu item (“{visibleItems[0].name}”)
            </button>
            <div className="mt-1 text-center text-[10px] text-[#8B6F4E]">Tap the button above if the normal Customize buttons only jiggle</div>
          </div>
        )}

        {Object.entries(itemsByCategory).map(([category, items]) => (
          <div key={category} className="mb-16 last:mb-0">
            <div className="mb-5 flex items-center gap-3">
              <h3 className="text-xl font-semibold tracking-tight text-[#5C4636]">{category}</h3>
              <div className="h-px flex-1 bg-[#E8DFD3]" />
            </div>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <ProductCard key={item.id} item={item} onCustomize={openConfigurator} />
              ))}
            </div>
          </div>
        ))}

        <div className="mt-12 rounded-3xl border border-[#E8DFD3] bg-white p-8 text-center">
          <p className="text-lg text-[#5C4636]">
            Don&apos;t see exactly what you need? We love custom requests.
          </p>
          <a
            href={`mailto:${activeMenu.contactEmail}?subject=Custom%20Order%20Inquiry`}
            className="mt-3 inline-block text-[#C17F59] underline decoration-dotted underline-offset-4 hover:text-[#A05E3F]"
          >
            Email us with your idea →
          </a>
        </div>
      </div>

      {/* How it Works */}
      <div className="border-y border-[#D4C5B0] bg-white py-14">
        <div className="mx-auto max-w-5xl px-6">
          <h3 className="section-title mb-8 text-center text-3xl tracking-tight text-[#2F2A25]">How Custom Orders Work</h3>
          <div className="grid gap-8 md:grid-cols-3 text-sm">
            {[
              ['1. Customize & Add', 'Use our configurator to build exactly what you want. Pricing updates live as you choose options.'],
              ['2. Review in Cart', 'Edit quantities, tweak any detail, or remove items before checking out.'],
              ['3. Checkout + Pay', 'We create a real order in Square. Pay securely with card. You get confirmation instantly.'],
            ].map(([title, desc], i) => (
              <div key={i} className="rounded-2xl border border-[#D4C5B0] bg-[#F8F4EC] p-6">
                <div className="font-semibold text-[#5C6B57]">{title}</div>
                <p className="mt-2 leading-relaxed text-[#4A4036]">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Checkout Section (simple customer form + Square handoff) */}
      <div id="checkout" className="mx-auto max-w-3xl px-6 py-20">
        <CheckoutSection
          onOpenCart={openCart}
          bakeryName={activeMenu.bakeryName}
          cartTick={cartCount}
        />
      </div>

      {/* Footer */}
      <footer className="border-t border-[#D4C5B0] bg-[#2F2A25] py-12 text-[#D4C5B0]">
        <div className="mx-auto max-w-5xl px-6 text-sm">
          <div className="flex flex-col items-center justify-between gap-y-4 md:flex-row">
            <div>
              <div className="font-display text-xl tracking-tight text-white">{activeMenu.bakeryName}</div>
              <div className="text-[#8B8175]">{activeMenu.pickupAddress}</div>
            </div>
            <div className="text-center text-[#8B8175] md:text-right">
              Made with care in a North Carolina home kitchen.<br />
              Questions? Text or call <a href={`tel:${activeMenu.contactPhone}`} className="hover:text-[#D4C5B0] hover:underline">{activeMenu.contactPhone}</a>
            </div>
          </div>
          <div className="mt-10 text-center text-[10px] tracking-widest text-[#6B5F52]">
            CUSTOM ORDER BUILDER • POWERED BY SQUARE PAYMENTS • NOT AFFILIATED WITH SQUARE, INC.
          </div>
        </div>
      </footer>

      {/* Modals & Drawers */}
      <ConfiguratorModal
        item={selectedItem}
        existingCartItem={editingCartItem}
        onClose={closeConfigurator}
        onAddedToCart={handleItemAdded}
      />

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        onEditItem={openEditConfigurator}
        onCheckout={handleCheckout}
      />

      {/* Visible debug panel for on-device mobile testing (iPhone Safari/Chrome) — no Mac needed */}
      {showDebug && (
      <div
        id="debug-panel"
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          background: 'rgba(0,0,0,0.92)',
          color: '#0f0',
          fontFamily: 'monospace',
          fontSize: '11px',
          padding: '3px 6px 6px',
          zIndex: 999999,
          maxHeight: '150px',
          overflowY: 'auto',
          borderTop: '2px solid #0f0',
          pointerEvents: 'auto'
        }}
      >
        {/* Always-visible last raw event (glanceable) */}
        <div style={{ background: '#111', padding: '2px 4px', marginBottom: '3px', borderRadius: '2px' }}>
          <span style={{ color: '#0af' }}>LAST RAW:</span> <span id="debug-last-raw" style={{ color: '#ff0' }}>waiting for any tap/pointer...</span>
        </div>

        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px', gap: '6px'}}>
          <strong style={{ fontSize: '10px' }}>DEBUG — tap cards / big 🔧 button. Yellow RAW = browser delivered the tap to JS</strong>
          <div style={{ display: 'flex', gap: '4px' }}>
            <button
              onClick={() => {
                if ((window as any).__forceOpenFirst) (window as any).__forceOpenFirst();
                else {
                  const first = (window as any).visibleItemsRef?.current?.[0];
                  if (first) console.log('manual force would need the real fn');
                }
              }}
              style={{ fontSize: '9px', background: '#5C6B57', color: '#fff', border: '1px solid #0f0', padding: '1px 5px', borderRadius: '2px' }}
            >
              FORCE 1st
            </button>
            <button 
              onClick={() => {
                const p = document.getElementById('debug-panel');
                if (p) {
                  // keep the LAST RAW line, clear the rest
                  const last = document.getElementById('debug-last-raw');
                  const lastText = last ? last.textContent : '';
                  p.innerHTML = '';
                  // re-create minimal structure
                  const lastBar = document.createElement('div');
                  lastBar.style.cssText = 'background:#111;padding:2px 4px;margin-bottom:3px;border-radius:2px';
                  lastBar.innerHTML = `<span style="color:#0af">LAST RAW:</span> <span id="debug-last-raw" style="color:#ff0">${lastText || 'cleared'}</span>`;
                  p.appendChild(lastBar);
                  const head = document.createElement('div');
                  head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:2px;gap:6px';
                  head.innerHTML = `<strong style="font-size:10px">DEBUG — cleared</strong>`;
                  p.appendChild(head);
                }
              }}
              style={{fontSize: '9px', background: '#333', color: '#0f0', border: '1px solid #0f0', padding: '1px 4px', borderRadius: '2px'}}
            >
              clear
            </button>
          </div>
        </div>
        <div style={{ fontSize: '9px', color: '#888', marginBottom: '2px' }}>
          If you see yellow RAW lines on tap → events reach JS. Then look for GLOBAL-SAFETY-NET or "openConfigurator called".
        </div>
      </div>
      )}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
/* Simple but effective Checkout section that prepares everything for Square  */
/* ────────────────────────────────────────────────────────────────────────── */
function CheckoutSection({
  onOpenCart,
  bakeryName: bakeryNameProp,
  cartTick,
}: {
  onOpenCart: () => void;
  bakeryName?: string;
  cartTick: number;
}) {
  const checkoutBakeryName = bakeryNameProp || bakeryName();
  const { data: session } = useSession();
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    eventDate: '',
    pickupOrDelivery: 'pickup' as 'pickup' | 'delivery',
    deliveryAddress: '',
    notesToBakery: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [cart, setCart] = useState<{ items: ConfiguredItem[] }>({ items: [] });

  useEffect(() => {
    setCart(loadCart());
  }, [cartTick]);

  const deliveryFee = form.pickupOrDelivery === 'delivery' ? deliveryFeeDollars() : 0;
  const totals = cart.items.reduce((s, i) => s + i.calculatedPrice, 0) + deliveryFee;

  const canSubmit =
    cart.items.length > 0 &&
    Boolean(form.name.trim()) &&
    isUsablePhone(form.phone) &&
    isUsableCheckoutEmail(form.email);

  async function handleSubmitOrder() {
    if (!canSubmit) {
      toast.error('Please fill out name, a real phone number, and email');
      return;
    }

    setSubmitting(true);

    // Build a beautiful plain-text order summary the bakery can paste anywhere
    const lines: string[] = [];
    lines.push(`ORDER REQUEST — ${checkoutBakeryName}`);
    lines.push(`Date: ${new Date().toLocaleDateString()}`);
    lines.push('');
    lines.push(`CUSTOMER: ${form.name}`);
    lines.push(`PHONE: ${form.phone}`);
    lines.push(`EMAIL: ${form.email}`);
    if (form.eventDate) lines.push(`EVENT / NEEDED BY: ${form.eventDate}`);
    lines.push(`FULFILLMENT: ${form.pickupOrDelivery.toUpperCase()}`);
    if (form.pickupOrDelivery === 'delivery' && form.deliveryAddress) {
      lines.push(`DELIVERY ADDRESS: ${form.deliveryAddress}`);
    }
    lines.push('');
    lines.push('─'.repeat(50));
    lines.push(`ITEMS (${cart.items.length}) — EST. TOTAL $${totals.toFixed(2)}`);
    lines.push('');

    cart.items.forEach((item, idx) => {
      lines.push(`${idx + 1}. ${item.quantity}× ${item.menuItemName} — $${item.calculatedPrice.toFixed(2)}`);
      item.priceBreakdown.forEach((b) => {
        if (b.amount !== item.basePrice) {
          lines.push(`     ${b.label}  ${b.amount >= 0 ? '+' : ''}$${b.amount.toFixed(2)}`);
        }
      });
      if (item.specialInstructions) {
        lines.push(`     Notes: ${item.specialInstructions}`);
      }
      if (item.inspirationImages && item.inspirationImages.length > 0) {
        lines.push(`     📸 Inspiration photos (${item.inspirationImages.length}):`);
        item.inspirationImages.forEach((img, i) => {
          lines.push(`        ${i + 1}. ${img.dataUrl}`);
        });
      }
      lines.push('');
    });

    if (form.notesToBakery) {
      lines.push('CUSTOMER NOTES:');
      lines.push(form.notesToBakery);
      lines.push('');
    }

    lines.push('─'.repeat(50));
    lines.push('This order was built using an NC cottage bakery custom configurator');

    const builtSummary = lines.join('\n');

    // Call our Square-backed API (works beautifully even without credentials)
    const res = await fetch('/api/square/create-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cartItems: cart.items,
        customer: {
          name: form.name,
          phone: form.phone,
          email: form.email,
          eventDate: form.eventDate || undefined,
          pickupOrDelivery: form.pickupOrDelivery,
          deliveryAddress: form.pickupOrDelivery === 'delivery' ? form.deliveryAddress : undefined,
          notesToBakery: form.notesToBakery || undefined,
        },
      }),
    });

    const data = await res.json();
    const summaryText = data.summary || builtSummary; // fallback to the one we built

    try {
      await navigator.clipboard.writeText(summaryText);
    } catch {}

    if (data.devMode) {
      toast.success('Order prepared (Square not yet connected)', {
        description: 'Add your credentials in .env.local — see .env.example. Summary copied.',
        duration: 8000,
      });
    } else {
      toast.success('Order created in Square!', {
        description: `Order ${data.orderId} is now in your Square Dashboard.`,
        duration: 8000,
      });
    }

    setTimeout(() => {
      const shouldOpen = confirm(
        data.devMode
          ? 'Square credentials missing. View the full formatted order summary?'
          : 'Order is in Square. View the full summary you can email/print?'
      );
      if (shouldOpen) {
        const w = window.open('', '_blank');
        if (w) {
          w.document.write(
            `<pre style="font-family:monospace;white-space:pre-wrap;padding:2rem;line-height:1.55;font-size:13px">${summaryText.replace(/</g, '&lt;')}</pre>`
          );
        }
      }
    }, 650);

    // Save to user's local order history if logged in
    if (session?.user?.email) {
      const orderRecord = {
        id: 'ord_' + Date.now(),
        date: new Date().toISOString(),
        items: cart.items.map(i => ({
          name: i.menuItemName,
          quantity: i.quantity,
          price: i.calculatedPrice
        })),
        status: 'Pending Review' as const,
        total: totals,
      };

      const key = ordersStorageKey(session.user.email);
      const existing = JSON.parse(localStorage.getItem(key) || '[]');
      localStorage.setItem(key, JSON.stringify([orderRecord, ...existing]));
    }

    setSubmitting(false);
  }

  return (
    <div className="rounded-3xl border border-[#D4C5B0] bg-white p-8 md:p-10">
      <div className="mb-8">
        <div className="text-xs uppercase tracking-[3px] text-[#5C6B57]">READY TO ORDER?</div>
        <h2 className="section-title mt-2 text-4xl tracking-tight text-[#2F2A25]">Checkout</h2>
        <p className="mt-2 text-[#5C4636]">
          This creates a professional order in Square with every customization clearly listed.
        </p>
      </div>

      {cart.items.length === 0 ? (
        <div className="rounded-2xl bg-[#F8F4EC] p-8 text-center">
          <p className="text-[#5C4636]">Your cart is empty.</p>
          <button onClick={onOpenCart} className="mt-4 text-sm font-medium text-[#5C6B57] underline">
            Open cart to add items
          </button>
        </div>
      ) : (
        <>
          <div className="mb-8 grid gap-6 md:grid-cols-2">
            <div>
              <label className="text-sm">Full name</label>
              <input
                className="mt-1.5 w-full rounded-xl px-4 py-3"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Alex Rivera"
              />
            </div>
            <div>
              <label className="text-sm">Phone number</label>
              <input
                className="mt-1.5 w-full rounded-xl px-4 py-3"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="(919) 555-0100"
              />
            </div>
            <div>
              <label className="text-sm">Email</label>
              <input
                type="email"
                className="mt-1.5 w-full rounded-xl px-4 py-3"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@email.com"
              />
            </div>
            <div>
              <label className="text-sm">Event / needed by date (optional)</label>
              <input
                type="date"
                className="mt-1.5 w-full rounded-xl px-4 py-3"
                value={form.eventDate}
                onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
              />
            </div>
          </div>

          <div className="mb-8">
            <label className="text-sm">Fulfillment</label>
            <div className="mt-2 flex gap-4">
              {(['pickup', 'delivery'] as const).map((type) => (
                <label
                  key={type}
                  className={`flex-1 cursor-pointer rounded-2xl border p-4 text-center transition ${form.pickupOrDelivery === type ? 'border-[#C17F59] bg-[#FDF8F3]' : 'border-[#E8DFD3] hover:bg-white'}`}
                >
                  <input
                    type="radio"
                    name="fulfillment"
                    className="sr-only"
                    checked={form.pickupOrDelivery === type}
                    onChange={() => setForm({ ...form, pickupOrDelivery: type })}
                  />
                  <div className="font-medium capitalize">{type}</div>
                  <div className="text-xs text-[#8B6F4E] mt-0.5">
                    {type === 'pickup'
                      ? 'NC cottage kitchen pickup'
                      : `Local delivery (+$${deliveryFeeDollars().toFixed(0)})`}
                  </div>
                </label>
              ))}
            </div>
          </div>

          {form.pickupOrDelivery === 'delivery' && (
            <div className="mb-8">
              <label className="text-sm">Delivery address</label>
              <textarea
                className="mt-1.5 w-full rounded-xl px-4 py-3"
                placeholder="Street, city, NC ZIP"
                value={form.deliveryAddress}
                onChange={(e) => setForm({ ...form, deliveryAddress: e.target.value })}
              />
            </div>
          )}

          <div className="mb-8">
            <label className="text-sm">Notes for the bakery (optional)</label>
            <textarea
              className="mt-1.5 w-full rounded-xl px-4 py-3"
              placeholder="Gate code, best time to call, setup help needed, etc."
              value={form.notesToBakery}
              onChange={(e) => setForm({ ...form, notesToBakery: e.target.value })}
            />
          </div>

          <button
            onClick={handleSubmitOrder}
            disabled={!canSubmit || submitting}
            className="btn-primary h-16 w-full rounded-2xl text-lg font-semibold disabled:opacity-50"
          >
            {submitting ? 'Preparing your order...' : `Submit Order Request — $${totals.toFixed(2)}`}
          </button>

          <p className="mt-4 text-center text-xs text-[#8B6F4E]">
            This sends a beautifully formatted order to the bakery and copies it to your clipboard.
            You will receive a Square payment link or invoice within a few hours (often much faster).
          </p>
        </>
      )}
    </div>
  );
}
