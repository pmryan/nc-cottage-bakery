import siteJson from '../site.json';

export type SiteTheme = {
  bg: string;
  bgAlt: string;
  text: string;
  muted: string;
  primary: string;
  primaryDark: string;
  border: string;
};

export type BakeryProfile = {
  name: string;
  tagline: string;
  brandEmoji: string;
  storagePrefix: string;
  location: string;
  phone: string;
  email: string;
  pickupAddress: string;
  cottageLawNotice: string;
  mainSiteUrl: string;
  mainSiteLabel: string;
  deliveryFee: number;
  taxRate: number;
  taxLabel: string;
  theme: SiteTheme;
};

const PLACEHOLDERS = new Set([
  'your bakery name',
  'short catchy description of your treats',
  'your location',
  'your city area',
  'by appointment only — your city area',
  '(555) 123-4567',
  '(555) 000-0000',
  '555-123-4567',
  'hello@yourdomain.com',
  'https://your-main-site.example.com',
  'raleigh cottage kitchen',
  'operates under your local cottage food laws. all items made in a home kitchen that may process common allergens.',
  'bakery-configurator',
]);

const DEFAULT_THEME: SiteTheme = {
  bg: '#F8F4EC',
  bgAlt: '#F1EBE0',
  text: '#2F2A25',
  muted: '#5C4636',
  primary: '#5C6B57',
  primaryDark: '#4A5D4F',
  border: '#D4C5B0',
};

export function isPlaceholderCopy(value: string | undefined | null): boolean {
  if (!value) return true;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return true;
  return PLACEHOLDERS.has(trimmed);
}

function pick(fileValue: unknown, envValue: string | undefined, fallback: string): string {
  const fromFile = typeof fileValue === 'string' ? fileValue.trim() : '';
  if (!isPlaceholderCopy(fromFile)) return fromFile;
  const env = typeof envValue === 'string' ? envValue.trim() : '';
  if (!isPlaceholderCopy(env)) return env;
  return fallback;
}

function boundedNumber(fileValue: unknown, envValue: string | undefined, fallback: number, max: number): number {
  const env = typeof envValue === 'string' ? envValue.trim() : '';
  if (env && !isPlaceholderCopy(env)) {
    const parsed = Number(env);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= max) return parsed;
  }
  if (typeof fileValue === 'number' && Number.isFinite(fileValue) && fileValue >= 0 && fileValue <= max) {
    return fileValue;
  }
  return fallback;
}

function hexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  return /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

function loadFile(): Record<string, unknown> {
  if (!siteJson || typeof siteJson !== 'object') return {};
  return siteJson as Record<string, unknown>;
}

const file = loadFile();
const themeFile =
  file.theme && typeof file.theme === 'object' ? (file.theme as Record<string, unknown>) : {};

export const profile: BakeryProfile = {
  name: pick(file.bakeryName, process.env.NEXT_PUBLIC_BAKERY_NAME, 'Your NC Cottage Bakery'),
  tagline: pick(
    file.tagline,
    process.env.NEXT_PUBLIC_TAGLINE,
    'Custom cakes and dipped treats from a home kitchen',
  ),
  brandEmoji: pick(file.brandEmoji, process.env.NEXT_PUBLIC_BRAND_EMOJI, '🧁'),
  storagePrefix: pick(file.storagePrefix, process.env.NEXT_PUBLIC_STORAGE_PREFIX, 'bakery-configurator'),
  location: pick(file.location, process.env.NEXT_PUBLIC_LOCATION, 'North Carolina'),
  phone: pick(file.contactPhone, process.env.NEXT_PUBLIC_CONTACT_PHONE, ''),
  email: pick(file.contactEmail, process.env.NEXT_PUBLIC_CONTACT_EMAIL, ''),
  pickupAddress: pick(file.pickupAddress, process.env.NEXT_PUBLIC_PICKUP_ADDRESS, 'By appointment'),
  cottageLawNotice: pick(
    file.cottageLawNotice,
    process.env.NEXT_PUBLIC_COTTAGE_LAW_NOTICE,
    'This bakery operates under North Carolina cottage food laws. Items are made in a home kitchen that may process common allergens. We cannot ship and do not offer interstate sales.',
  ),
  mainSiteUrl: pick(file.mainSiteUrl, process.env.NEXT_PUBLIC_MAIN_SITE_URL, ''),
  mainSiteLabel: pick(file.mainSiteLabel, process.env.NEXT_PUBLIC_MAIN_SITE_LABEL, 'Back to our website'),
  deliveryFee: boundedNumber(file.deliveryFee, process.env.NEXT_PUBLIC_DELIVERY_FEE, 15, 500),
  taxRate: boundedNumber(file.taxRate, process.env.NEXT_PUBLIC_TAX_RATE, 0.0475, 0.25),
  taxLabel: pick(file.taxLabel, process.env.NEXT_PUBLIC_TAX_LABEL, 'Estimated tax'),
  theme: {
    bg: hexColor(themeFile.bg, DEFAULT_THEME.bg),
    bgAlt: hexColor(themeFile.bgAlt, DEFAULT_THEME.bgAlt),
    text: hexColor(themeFile.text, DEFAULT_THEME.text),
    muted: hexColor(themeFile.muted, DEFAULT_THEME.muted),
    primary: hexColor(themeFile.primary, DEFAULT_THEME.primary),
    primaryDark: hexColor(themeFile.primaryDark, DEFAULT_THEME.primaryDark),
    border: hexColor(themeFile.border, DEFAULT_THEME.border),
  },
};

export type BakeryOwner = { id: string; name: string };

export function bakeryOwners(): BakeryOwner[] {
  const raw = file.owners;
  if (!Array.isArray(raw)) return [];
  const owners: BakeryOwner[] = [];
  const limit = Math.min(raw.length, 8);
  for (let i = 0; i < limit; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const record = item as { id?: unknown; name?: unknown };
    const id = typeof record.id === 'string' ? record.id.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24) : '';
    const name = typeof record.name === 'string' ? record.name.trim().slice(0, 40) : '';
    if (!id || !name) continue;
    owners.push({ id, name });
  }
  return owners;
}

export type SiteConfig = {
  canonicalOrigin?: string;
  aliasHosts?: string[];
  bakeryName?: string;
  tagline?: string;
  brandEmoji?: string;
  storagePrefix?: string;
  location?: string;
};

export const site: SiteConfig = {
  canonicalOrigin: typeof file.canonicalOrigin === 'string' ? file.canonicalOrigin : undefined,
  aliasHosts: Array.isArray(file.aliasHosts) ? file.aliasHosts.filter((host) => typeof host === 'string') : undefined,
  bakeryName: profile.name,
  tagline: profile.tagline,
  brandEmoji: profile.brandEmoji,
  storagePrefix: profile.storagePrefix,
  location: profile.location,
};

export function bakeryName(): string {
  return profile.name;
}

export function brandEmoji(): string {
  return profile.brandEmoji;
}

export function storagePrefix(): string {
  return profile.storagePrefix;
}

export function menuStorageKey(): string {
  return `${storagePrefix()}-menu`;
}

export function ordersStorageKey(email: string): string {
  return `${storagePrefix()}-orders-${email.trim().toLowerCase()}`;
}

export function backupsStorageKey(): string {
  return `${storagePrefix()}-menu-backups`;
}

export function themeVars(): Record<string, string> {
  return {
    '--color-bg': profile.theme.bg,
    '--color-bg-alt': profile.theme.bgAlt,
    '--color-text': profile.theme.text,
    '--color-text-muted': profile.theme.muted,
    '--color-primary': profile.theme.primary,
    '--color-primary-dark': profile.theme.primaryDark,
    '--color-border': profile.theme.border,
  };
}
