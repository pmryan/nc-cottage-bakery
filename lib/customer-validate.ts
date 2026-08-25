export function isUsablePhone(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) return false;
  if (/^0+$/.test(digits)) return false;
  return true;
}

export function isUsableCheckoutEmail(value: string): boolean {
  const email = value.trim().toLowerCase();
  if (email.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function deliveryFeeDollars(): number {
  const raw = process.env.NEXT_PUBLIC_DELIVERY_FEE;
  const n = raw ? Number(raw) : 15;
  return Number.isFinite(n) && n >= 0 ? n : 15;
}
