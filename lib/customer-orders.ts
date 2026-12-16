import { ordersStorageKey, storagePrefix } from './site';

export type StoredOrderItem = {
  name: string;
  quantity: number;
  price: number;
  menuItemId?: string;
};

export type StoredOrder = {
  id: string;
  date: string;
  items: StoredOrderItem[];
  status: 'Pending review';
  total: number;
  email: string;
  eventDate?: string;
  devMode: boolean;
};

export type ConfirmationRecord = StoredOrder;

function confirmationKey(): string {
  return `${storagePrefix()}-last-confirmation`;
}

export function saveConfirmation(order: ConfirmationRecord): void {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(confirmationKey(), JSON.stringify(order));
}

export function loadConfirmation(): ConfirmationRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(confirmationKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ConfirmationRecord;
    if (!parsed || typeof parsed.id !== 'string' || !Array.isArray(parsed.items)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveCustomerOrder(order: StoredOrder): void {
  if (typeof window === 'undefined') return;
  const key = ordersStorageKey(order.email);
  let existing: StoredOrder[] = [];
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as StoredOrder[]) : [];
    if (Array.isArray(parsed)) existing = parsed.slice(0, 50);
  } catch {
    existing = [];
  }
  localStorage.setItem(key, JSON.stringify([order, ...existing].slice(0, 50)));
}

export function loadCustomerOrders(email: string): StoredOrder[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ordersStorageKey(email));
    const parsed = raw ? (JSON.parse(raw) as StoredOrder[]) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 50);
  } catch {
    return [];
  }
}
