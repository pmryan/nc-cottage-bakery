import { profile } from './site';

export type Fulfillment = 'pickup' | 'delivery';

export type OrderEstimate = {
  subtotal: number;
  delivery: number;
  tax: number;
  total: number;
  taxLabel: string;
  deliveryFee: number;
};

function money(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

/** One total for cart, checkout, and the submit button. Tax applies to items plus delivery. */
export function estimateOrder(subtotal: number, fulfillment: Fulfillment): OrderEstimate {
  const safeSubtotal = money(Math.max(0, subtotal));
  const delivery = fulfillment === 'delivery' ? money(profile.deliveryFee) : 0;
  const taxable = money(safeSubtotal + delivery);
  const tax = money(taxable * profile.taxRate);
  return {
    subtotal: safeSubtotal,
    delivery,
    tax,
    total: money(taxable + tax),
    taxLabel: profile.taxLabel,
    deliveryFee: money(profile.deliveryFee),
  };
}
