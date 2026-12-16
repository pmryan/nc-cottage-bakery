import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getSecret } from './secrets';
import { storagePrefix } from './site';

export const CLIENT_EVENTS = ['page_view', 'item_view', 'add_to_cart', 'checkout_start'] as const;
const MAX_LINES = 5000;
const MAX_LINE = 1800;
const FILE_PATH = path.join(process.cwd(), '.data', 'analytics.jsonl');

export type AnalyticsItem = { id: string; name: string; quantity: number };

export type AnalyticsEvent = {
  v: 1;
  type: string;
  at: string;
  tenant: string;
  path?: string;
  itemId?: string;
  itemName?: string;
  orderId?: string;
  devMode?: boolean;
  totalCents?: number;
  eventDate?: string;
  emailHash?: string;
  items?: AnalyticsItem[];
};

export type AnalyticsSummary = {
  source: 'file' | 'instance' | 'none';
  tenant: string;
  note: string;
  visits: number | null;
  itemViews: number | null;
  addToCart: number | null;
  checkoutStarts: number | null;
  orders: number | null;
  devOrders: number | null;
  revenueCents: number | null;
  weekRevenueCents: number | null;
  monthRevenueCents: number | null;
  averageCents: number | null;
  pendingOrders: number | null;
  topItems: { name: string; count: number }[] | null;
  noticeDays: number | null;
  repeatCustomers: number | null;
};

export function analyticsBackend(): 'file' | 'instance' | 'none' {
  const flag = process.env.ANALYTICS_STORE?.trim().toLowerCase();
  if (flag === 'none' || flag === 'off' || flag === '0') return 'none';
  if (process.env.VERCEL) return 'instance';
  if (flag === 'file' || flag === 'instance' || !flag) return flag === 'instance' ? 'instance' : 'file';
  return 'none';
}

function storePath(): string | null {
  const backend = analyticsBackend();
  if (backend === 'file') return FILE_PATH;
  if (backend === 'instance') return path.join('/tmp', 'bakery-analytics.jsonl');
  return null;
}

export function hashEmail(email: string): string | undefined {
  const key = getSecret('AUTH_SECRET');
  if (!key) return undefined;
  const normal = email.trim().toLowerCase();
  if (!normal.includes('@') || normal.length > 254) return undefined;
  return createHmac('sha256', key).update(normal).digest('hex').slice(0, 32);
}

function clip(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.replace(/[\r\n]/g, ' ').trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, max);
}

export function sanitizeClientEvent(body: unknown, tenant: string): AnalyticsEvent | null {
  if (!body || typeof body !== 'object') return null;
  const raw = body as Record<string, unknown>;
  const type = typeof raw.type === 'string' ? raw.type : '';
  if (!CLIENT_EVENTS.includes(type as (typeof CLIENT_EVENTS)[number])) return null;
  return {
    v: 1,
    type,
    at: new Date().toISOString(),
    tenant,
    path: clip(raw.path, 120),
    itemId: clip(raw.itemId, 80),
    itemName: clip(raw.itemName, 80),
  };
}

export function appendEvent(event: AnalyticsEvent): boolean {
  const file = storePath();
  if (!file) return false;
  const line = JSON.stringify(event);
  if (line.length > MAX_LINE) return false;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.appendFileSync(file, `${line}\n`, { encoding: 'utf8', mode: 0o600 });
    return true;
  } catch {
    return false;
  }
}

export function readEvents(tenant: string): AnalyticsEvent[] {
  const file = storePath();
  if (!file) return [];
  let text = '';
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return [];
  }
  const lines = text.split(/\n/);
  const start = Math.max(0, lines.length - MAX_LINES);
  const events: AnalyticsEvent[] = [];
  for (let i = start; i < lines.length && events.length < MAX_LINES; i++) {
    if (!lines[i]) continue;
    try {
      const parsed = JSON.parse(lines[i]) as AnalyticsEvent;
      if (parsed && parsed.v === 1 && parsed.tenant === tenant && typeof parsed.type === 'string') {
        events.push(parsed);
      }
    } catch {
      // skip a damaged line
    }
  }
  return events;
}

function countType(events: AnalyticsEvent[], type: string): number {
  let n = 0;
  const limit = Math.min(events.length, MAX_LINES);
  for (let i = 0; i < limit; i++) if (events[i].type === type) n += 1;
  return n;
}

function inWindow(at: string, now: number, windowMs: number): boolean {
  const time = Date.parse(at);
  return Number.isFinite(time) && now - time <= windowMs && time <= now;
}

function sameMonth(at: string, now: Date): boolean {
  const time = Date.parse(at);
  if (!Number.isFinite(time)) return false;
  const date = new Date(time);
  return date.getUTCFullYear() === now.getUTCFullYear() && date.getUTCMonth() === now.getUTCMonth();
}

function revenueIn(events: AnalyticsEvent[], match: (event: AnalyticsEvent) => boolean): number {
  let cents = 0;
  const limit = Math.min(events.length, MAX_LINES);
  for (let i = 0; i < limit; i++) {
    const event = events[i];
    if (event.type !== 'order_placed' || event.devMode) continue;
    if (!match(event)) continue;
    const total = event.totalCents;
    if (typeof total === 'number' && total >= 0 && total < 10_000_000) cents += Math.round(total);
  }
  return cents;
}

function topItems(events: AnalyticsEvent[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  const limit = Math.min(events.length, MAX_LINES);
  for (let i = 0; i < limit; i++) {
    const items = events[i].items;
    if (!items) continue;
    const itemLimit = Math.min(items.length, 20);
    for (let j = 0; j < itemLimit; j++) {
      const name = items[j].name?.slice(0, 80);
      if (!name) continue;
      counts.set(name, (counts.get(name) || 0) + (items[j].quantity || 1));
      if (counts.size > 200) break;
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, count }));
}

function noticeDays(events: AnalyticsEvent[]): number | null {
  let total = 0;
  let count = 0;
  const limit = Math.min(events.length, MAX_LINES);
  for (let i = 0; i < limit; i++) {
    const event = events[i];
    if (event.type !== 'order_placed' || !event.eventDate) continue;
    const needed = Date.parse(`${event.eventDate}T00:00:00Z`);
    const placed = Date.parse(event.at);
    if (!Number.isFinite(needed) || !Number.isFinite(placed)) continue;
    const days = Math.round((needed - placed) / 86_400_000);
    if (days < 0 || days > 365) continue;
    total += days;
    count += 1;
  }
  if (count === 0) return null;
  return Math.round(total / count);
}

function repeatCustomers(events: AnalyticsEvent[]): number | null {
  const counts = new Map<string, number>();
  let hashed = 0;
  const limit = Math.min(events.length, MAX_LINES);
  for (let i = 0; i < limit; i++) {
    const event = events[i];
    if (event.type !== 'order_placed' || event.devMode || !event.emailHash) continue;
    hashed += 1;
    counts.set(event.emailHash, (counts.get(event.emailHash) || 0) + 1);
  }
  if (hashed === 0) return null;
  let repeats = 0;
  for (const count of counts.values()) if (count >= 2) repeats += 1;
  return repeats;
}

export function summarize(events: AnalyticsEvent[], now = new Date()): Omit<AnalyticsSummary, 'source' | 'tenant' | 'note'> {
  const nowMs = now.getTime();
  const orders = countType(events, 'order_placed');
  let devOrders = 0;
  const limit = Math.min(events.length, MAX_LINES);
  for (let i = 0; i < limit; i++) {
    if (events[i].type === 'order_placed' && events[i].devMode) devOrders += 1;
  }
  const realOrders = orders - devOrders;
  const revenueCents = revenueIn(events, () => true);
  const averageCents = realOrders > 0 ? Math.round(revenueCents / realOrders) : null;
  return {
    visits: countType(events, 'page_view'),
    itemViews: countType(events, 'item_view'),
    addToCart: countType(events, 'add_to_cart'),
    checkoutStarts: countType(events, 'checkout_start'),
    orders: realOrders,
    devOrders,
    revenueCents,
    weekRevenueCents: revenueIn(events, (event) => inWindow(event.at, nowMs, 7 * 86_400_000)),
    monthRevenueCents: revenueIn(events, (event) => sameMonth(event.at, now)),
    averageCents,
    pendingOrders: orders,
    topItems: topItems(events),
    noticeDays: noticeDays(events),
    repeatCustomers: repeatCustomers(events),
  };
}

const EMPTY_NUMBERS: Omit<AnalyticsSummary, 'source' | 'tenant' | 'note'> = {
  visits: null,
  itemViews: null,
  addToCart: null,
  checkoutStarts: null,
  orders: null,
  devOrders: null,
  revenueCents: null,
  weekRevenueCents: null,
  monthRevenueCents: null,
  averageCents: null,
  pendingOrders: null,
  topItems: null,
  noticeDays: null,
  repeatCustomers: null,
};

export function buildSummary(now = new Date()): AnalyticsSummary {
  const tenant = storagePrefix();
  const backend = analyticsBackend();
  if (backend === 'none') {
    return {
      source: 'none',
      tenant,
      note: 'Visits, the order funnel, and revenue are not available yet. These are not zeros, and they are not estimates.',
      ...EMPTY_NUMBERS,
    };
  }
  const stats = summarize(readEvents(tenant), now);
  const quiet = (stats.visits || 0) + (stats.orders || 0) + (stats.devOrders || 0) === 0;
  const scope = backend === 'instance'
    ? 'Counts are from this running copy of the site. They reset when that copy stops, and they are not every visitor.'
    : 'Counts are from this computer only. They are not combined with the public website.';
  const note = quiet
    ? `Nothing has been recorded yet. The zeros below are empty counts, not a sample. ${scope} Practice orders are not revenue.`
    : `${scope} Practice orders are not revenue.`;
  return { source: backend, tenant, note, ...stats };
}
