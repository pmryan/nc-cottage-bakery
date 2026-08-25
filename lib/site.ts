import siteJson from '../site.json';

export type SiteConfig = {
  canonicalOrigin?: string;
  aliasHosts?: string[];
  bakeryName?: string;
  tagline?: string;
  brandEmoji?: string;
  storagePrefix?: string;
  location?: string;
};

const DEFAULTS = {
  bakeryName: 'Your NC Cottage Bakery',
  brandEmoji: '🧁',
  storagePrefix: 'bakery-configurator',
} as const;

function loadSiteJson(): Partial<SiteConfig> {
  try {
    // Overlay copies site.json onto the repo root before next dev/build.
    // Missing or invalid file is fine — try/catch keeps template defaults.
    if (!siteJson || typeof siteJson !== 'object') return {};
    return siteJson as Partial<SiteConfig>;
  } catch {
    return {};
  }
}

const fromFile = loadSiteJson();

export const site: SiteConfig = {
  canonicalOrigin: fromFile.canonicalOrigin,
  aliasHosts: fromFile.aliasHosts,
  bakeryName:
    fromFile.bakeryName ||
    process.env.NEXT_PUBLIC_BAKERY_NAME ||
    DEFAULTS.bakeryName,
  tagline: fromFile.tagline || process.env.NEXT_PUBLIC_TAGLINE,
  brandEmoji:
    fromFile.brandEmoji ||
    process.env.NEXT_PUBLIC_BRAND_EMOJI ||
    DEFAULTS.brandEmoji,
  storagePrefix:
    fromFile.storagePrefix ||
    process.env.NEXT_PUBLIC_STORAGE_PREFIX ||
    DEFAULTS.storagePrefix,
  location: fromFile.location || process.env.NEXT_PUBLIC_LOCATION,
};

export function bakeryName(): string {
  return site.bakeryName || DEFAULTS.bakeryName;
}

export function brandEmoji(): string {
  return site.brandEmoji || DEFAULTS.brandEmoji;
}

export function storagePrefix(): string {
  return site.storagePrefix || DEFAULTS.storagePrefix;
}

export function menuStorageKey(): string {
  return `${storagePrefix()}-menu`;
}

export function ordersStorageKey(email: string): string {
  return `${storagePrefix()}-orders-${email}`;
}

export function backupsStorageKey(): string {
  return `${storagePrefix()}-menu-backups`;
}
