import assert from 'node:assert/strict';
import test from 'node:test';
import { estimateOrder } from './order-estimate';
import { holdDecision, isSiteHoldEnabled } from './site-hold';
import { resolvePublicOrigin } from './secrets';
import { summarize, type AnalyticsEvent } from './analytics';
import { isPlaceholderCopy } from './site';

test('placeholder brand copy does not count as a real bakery name', () => {
  assert.equal(isPlaceholderCopy('Your Bakery Name'), true);
  assert.equal(isPlaceholderCopy('bakery-configurator'), true);
  assert.equal(isPlaceholderCopy('hello@yourdomain.com'), true);
  assert.equal(
    isPlaceholderCopy('Operates under your local cottage food laws. All items made in a home kitchen that may process common allergens.'),
    true,
  );
  assert.equal(isPlaceholderCopy('Sprinkled Forest Bakery'), false);
  assert.equal(isPlaceholderCopy('Your NC Cottage Bakery'), false);
});

test('estimated total includes delivery and tax', () => {
  const pickup = estimateOrder(100, 'pickup');
  const delivery = estimateOrder(100, 'delivery');
  assert.equal(pickup.total, Math.round((100 + pickup.tax) * 100) / 100);
  assert.ok(delivery.delivery > 0);
  assert.equal(delivery.total, Math.round((100 + delivery.delivery + delivery.tax) * 100) / 100);
  assert.ok(delivery.total > pickup.total);
});

test('hold rewrites the shop and leaves unknown paths to 404', () => {
  const on = { SITE_BUILD_IN_PROGRESS: 'on' };
  assert.equal(holdDecision('/', on), 'rewrite');
  assert.equal(holdDecision('/menu', on), 'rewrite');
  assert.equal(holdDecision('/checkout', on), 'rewrite');
  assert.equal(holdDecision('/login', on), 'allow');
  assert.equal(holdDecision('/admin', on), 'allow');
  assert.equal(holdDecision('/account/orders', on), 'allow');
  assert.equal(holdDecision('/api/square/create-order', on), 'allow');
  assert.equal(holdDecision('/analytics', on), 'allow');
  assert.equal(holdDecision('/no-such-page', on), 'allow');
  assert.equal(isSiteHoldEnabled({ VERCEL_ENV: 'production' }), true);
  assert.equal(isSiteHoldEnabled({ VERCEL_ENV: 'production', SITE_BUILD_IN_PROGRESS: 'off' }), false);
  assert.equal(isSiteHoldEnabled({}), false);
});

test('localhost AUTH_URL does not pin a public host', () => {
  const request = new Request('https://preview.example.com/login', {
    headers: { host: 'preview.example.com', 'x-forwarded-proto': 'https' },
  });
  assert.equal(resolvePublicOrigin(request, 'http://localhost:3000'), 'https://preview.example.com');
  const local = new Request('http://localhost:3000/login', { headers: { host: 'localhost:3000' } });
  assert.equal(resolvePublicOrigin(local, 'http://localhost:3000'), 'http://localhost:3000');
});

test('analytics summary does not invent revenue when there are no events', () => {
  const empty = summarize([]);
  assert.equal(empty.visits, 0);
  assert.equal(empty.revenueCents, 0);
  assert.equal(empty.orders, 0);
  assert.equal(empty.repeatCustomers, null);
});

test('analytics revenue ignores practice orders', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  const events: AnalyticsEvent[] = [
    {
      v: 1,
      type: 'order_placed',
      at: '2026-12-16T11:00:00Z',
      tenant: 'bakery',
      devMode: true,
      totalCents: 5000,
      emailHash: 'abc',
    },
    {
      v: 1,
      type: 'order_placed',
      at: '2026-12-10T11:00:00Z',
      tenant: 'bakery',
      devMode: false,
      totalCents: 2000,
      emailHash: 'abc',
      eventDate: '2026-12-16',
      items: [{ id: 'cake', name: 'Cake', quantity: 1 }],
    },
    {
      v: 1,
      type: 'page_view',
      at: '2026-12-16T10:00:00Z',
      tenant: 'bakery',
    },
  ];
  const summary = summarize(events, now);
  assert.equal(summary.visits, 1);
  assert.equal(summary.devOrders, 1);
  assert.equal(summary.orders, 1);
  assert.equal(summary.revenueCents, 2000);
  assert.equal(summary.repeatCustomers, 1);
  assert.equal(summary.averageCents, 2000);
  assert.equal(summary.noticeDays, 6);
  assert.equal(summary.topItems?.[0]?.name, 'Cake');
});

test('a practice order still produces an average and explains the other figures', () => {
  const summary = summarize([
    {
      v: 1,
      type: 'order_placed',
      at: '2026-12-16T12:00:00Z',
      tenant: 'bakery',
      devMode: true,
      totalCents: 7437,
      emailHash: 'one',
    },
  ]);
  assert.equal(summary.averageCents, 7437);
  assert.match(summary.averageDetail || '', /practice/i);
  assert.equal(summary.noticeDays, null);
  assert.match(summary.noticeDetail || '', /needed-by/i);
  assert.equal(summary.repeatCustomers, 0);
  assert.equal(summary.revenueCents, 0);
});
