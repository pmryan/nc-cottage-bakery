/**
 * Cart management with localStorage persistence.
 * All cart operations are pure + side-effect free except for the persistence layer.
 */

import { calculateLineTotal } from './pricing';
import { storagePrefix } from './site';
import { ConfiguredItem, CartState, CustomerInfo, MenuItem } from './types';

const MAX_QTY = 24;
const MAX_LINES = 40;

function cartKey(): string {
  return `${storagePrefix()}-cart-v1`;
}

function customerKey(): string {
  return `${storagePrefix()}-customer-v1`;
}

export function loadCart(): CartState {
  if (typeof window === 'undefined') {
    return { items: [], lastUpdated: new Date().toISOString() };
  }

  try {
    const raw = localStorage.getItem(cartKey());
    if (!raw) return { items: [], lastUpdated: new Date().toISOString() };

    const parsed = JSON.parse(raw) as CartState;
    return parsed;
  } catch {
    return { items: [], lastUpdated: new Date().toISOString() };
  }
}

export function saveCart(state: CartState): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(cartKey(), JSON.stringify(state));
  window.dispatchEvent(new Event('bakery-cart'));
}

export function addToCart(item: Omit<ConfiguredItem, 'id' | 'addedAt'>): ConfiguredItem {
  const newItem: ConfiguredItem = {
    ...item,
    id: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    addedAt: new Date().toISOString(),
  };

  const current = loadCart();
  const next: CartState = {
    items: [...current.items, newItem],
    lastUpdated: new Date().toISOString(),
  };

  saveCart(next);
  return newItem;
}

export function updateCartItem(id: string, updates: Partial<ConfiguredItem>): void {
  const current = loadCart();
  const nextItems = current.items.map((it) =>
    it.id === id ? { ...it, ...updates } : it
  );

  const next: CartState = {
    items: nextItems,
    lastUpdated: new Date().toISOString(),
  };
  saveCart(next);
}

export function removeFromCart(id: string): void {
  const current = loadCart();
  const next: CartState = {
    items: current.items.filter((it) => it.id !== id),
    lastUpdated: new Date().toISOString(),
  };
  saveCart(next);
}

export function clearCart(): void {
  const empty: CartState = {
    items: [],
    lastUpdated: new Date().toISOString(),
  };
  saveCart(empty);
}

export function setLineQuantity(id: string, quantity: number, menuItems: MenuItem[]): boolean {
  const current = loadCart();
  const nextItems: ConfiguredItem[] = [];
  let found = false;
  const limit = Math.min(current.items.length, MAX_LINES);
  for (let i = 0; i < limit; i++) {
    const line = current.items[i];
    if (line.id !== id) {
      nextItems.push(line);
      continue;
    }
    found = true;
    const menuItem = menuItems.find((item) => item.id === line.menuItemId);
    const min = menuItem?.minQuantity || 1;
    const qty = Math.max(min, Math.min(MAX_QTY, Math.floor(quantity) || min));
    if (!menuItem || line.quantity <= 0) {
      const unit = line.quantity > 0 ? line.calculatedPrice / line.quantity : line.basePrice;
      nextItems.push({ ...line, quantity: qty, calculatedPrice: Math.round(unit * qty * 100) / 100 });
      continue;
    }
    const priced = calculateLineTotal(menuItem, line.selections, qty);
    nextItems.push({
      ...line,
      quantity: qty,
      calculatedPrice: priced.totalPrice,
      priceBreakdown: priced.breakdown,
    });
  }
  if (!found) return false;
  saveCart({ items: nextItems, lastUpdated: new Date().toISOString() });
  return true;
}

export function getCartTotals(items: ConfiguredItem[]) {
  let subtotal = 0;
  let itemCount = 0;
  const limit = Math.min(items.length, MAX_LINES);
  for (let i = 0; i < limit; i++) {
    subtotal += items[i].calculatedPrice;
    itemCount += items[i].quantity;
  }
  return {
    subtotal: Math.round(subtotal * 100) / 100,
    itemCount,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Customer info persistence (so they don't re-type on every visit)

export function saveCustomerInfo(info: Partial<CustomerInfo>): void {
  if (typeof window === 'undefined') return;
  const existing = loadCustomerInfo();
  localStorage.setItem(customerKey(), JSON.stringify({ ...existing, ...info }));
}

export function loadCustomerInfo(): Partial<CustomerInfo> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(customerKey());
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}
