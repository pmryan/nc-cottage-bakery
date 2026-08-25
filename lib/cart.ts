/**
 * Cart management with localStorage persistence.
 * All cart operations are pure + side-effect free except for the persistence layer.
 */

import { ConfiguredItem, CartState, CustomerInfo } from './types';

const CART_STORAGE_KEY = 'bakery-configurator-cart-v1';
const CUSTOMER_STORAGE_KEY = 'bakery-configurator-customer-v1';

export function loadCart(): CartState {
  if (typeof window === 'undefined') {
    return { items: [], lastUpdated: new Date().toISOString() };
  }

  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return { items: [], lastUpdated: new Date().toISOString() };

    const parsed = JSON.parse(raw) as CartState;
    return parsed;
  } catch {
    return { items: [], lastUpdated: new Date().toISOString() };
  }
}

export function saveCart(state: CartState): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state));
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

export function getCartTotals(items: ConfiguredItem[]) {
  const subtotal = items.reduce((sum, item) => sum + item.calculatedPrice, 0);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  // Simple tax estimate (NC 4.75% + possible local). This is just for display.
  // Real tax should be calculated by Square at checkout time.
  const estimatedTax = Math.round(subtotal * 0.0475 * 100) / 100;

  return {
    subtotal: Math.round(subtotal * 100) / 100,
    estimatedTax: Math.round(estimatedTax * 100) / 100,
    itemCount,
    grandTotal: Math.round((subtotal + estimatedTax) * 100) / 100,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Customer info persistence (so they don't re-type on every visit)

export function saveCustomerInfo(info: Partial<CustomerInfo>): void {
  if (typeof window === 'undefined') return;
  const existing = loadCustomerInfo();
  localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify({ ...existing, ...info }));
}

export function loadCustomerInfo(): Partial<CustomerInfo> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CUSTOMER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}
