import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  appendBlobEvent,
  appendPostgresEvent,
  blobConfigured,
  postgresConfigured,
  readBlobEvents,
  readPostgresEvents,
} from './analytics-durable';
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
  source: 'file' | 'instance' | 'blob' | 'postgres' | 'none';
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
  averageDetail: string | null;
  pendingOrders: number | null;
  topItems: { name: string; count: number }[] | null;
  noticeDays: number | null;
  noticeDetail: string | null;
  repeatCustomers: number | null;
  repeatDetail: string | null;
};

export function analyticsBackend(): 'blob' | 'postgres' | 'file' | 'instance' | 'none' {
  if (blobConfigured()) return 'blob';
  if (postgresConfigured()) return 'postgres';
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

export async function appendEvent(event: AnalyticsEvent): Promise<boolean> {
  const line = JSON.stringify(event);
  if (line.length > MAX_LINE) return false;
  if (blobConfigured()) {
    const saved = await appendBlobEvent(event.tenant, line);
    if (saved) return true;
  }
  if (postgresConfigured()) {
    const saved = await appendPostgresEvent(event.tenant, line);
    if (saved) return true;
  }
  return appendLocalEvent(event);
}

function appendLocalEvent(event: AnalyticsEvent): boolean {
  const file = storePath() || (process.env.VERCEL ? path.join('/tmp', 'bakery-analytics.jsonl') : FILE_PATH);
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

function orderTotals(events: AnalyticsEvent[], devMode: boolean): number[] {
  const totals: number[] = [];
  const limit = Math.min(events.length, MAX_LINES);
  for (let i = 0; i < limit; i++) {
    const event = events[i];
    if (event.type !== 'order_placed' || Boolean(event.devMode) !== devMode) continue;
    if (typeof event.totalCents !== 'number' || event.totalCents < 0) continue;
    totals.push(Math.round(event.totalCents));
    if (totals.length >= MAX_LINES) break;
  }
  return totals;
}

function averageOf(totals: number[]): number | null {
  if (totals.length === 0) return null;
  let sum = 0;
  for (let i = 0; i < totals.length; i++) sum += totals[i];
  return Math.round(sum / totals.length);
}

function repeatCustomers(events: AnalyticsEvent[]): { count: number | null; detail: string | null } {
  let orders = 0;
  let hashed = 0;
  const counts = new Map<string, number>();
  const limit = Math.min(events.length, MAX_LINES);
  for (let i = 0; i < limit; i++) {
    const event = events[i];
    if (event.type !== 'order_placed') continue;
    orders += 1;
    if (!event.emailHash) continue;
    hashed += 1;
    counts.set(event.emailHash, (counts.get(event.emailHash) || 0) + 1);
  }
  if (orders === 0) return { count: null, detail: 'No orders yet.' };
  if (hashed === 0) {
    return { count: null, detail: 'These orders do not have an email saved, so repeat customers cannot be counted.' };
  }
  let repeats = 0;
  for (const count of counts.values()) if (count >= 2) repeats += 1;
  return { count: repeats, detail: null };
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
  const paidAverage = averageOf(orderTotals(events, false));
  const practiceAverage = averageOf(orderTotals(events, true));
  const repeats = repeatCustomers(events);
  const notice = noticeDays(events);
  const averageCents = paidAverage ?? practiceAverage;
  const averageDetail = paidAverage !== null
    ? null
    : practiceAverage !== null
      ? 'From practice orders only. No paid orders yet.'
      : 'No orders yet.';
  const noticeDetail = notice !== null ? null : orders === 0 ? 'No orders yet.' : 'No needed-by date was given on these orders.';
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
    averageDetail,
    pendingOrders: orders,
    topItems: topItems(events),
    noticeDays: notice,
    noticeDetail,
    repeatCustomers: repeats.count,
    repeatDetail: repeats.detail,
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
  averageDetail: null,
  pendingOrders: null,
  topItems: null,
  noticeDays: null,
  noticeDetail: null,
  repeatCustomers: null,
  repeatDetail: null,
};

export async function buildSummary(now = new Date()): Promise<AnalyticsSummary> {
  const tenant = storagePrefix();
  const backend = analyticsBackend();
  if (backend === 'blob' || backend === 'postgres') {
    const events = backend === 'blob' ? await readBlobEvents(tenant) : await readPostgresEvents(tenant);
    const stats = summarize(events || []);
    const quiet = (stats.visits || 0) + (stats.orders || 0) + (stats.devOrders || 0) === 0;
    const kept = backend === 'blob'
      ? 'Counts are saved with the bakery and stay when this copy restarts.'
      : 'Counts are saved in the bakery database and stay when this copy restarts.';
    const note = quiet
      ? `Nothing has been recorded yet. The zeros below are empty counts, not a sample. ${kept} Practice orders are not revenue.`
      : `${kept} Practice orders are not revenue.`;
    return { source: backend, tenant, note, ...stats };
  }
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
