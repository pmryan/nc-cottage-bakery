'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import type { AnalyticsSummary } from '@/lib/analytics';
import { bakeryName } from '@/lib/site';

type LoadState =
  | { kind: 'loading' }
  | { kind: 'locked' }
  | { kind: 'ready'; summary: AnalyticsSummary }
  | { kind: 'error'; message: string };

const SAMPLE: AnalyticsSummary = {
  source: 'file',
  tenant: 'sample',
  note: 'Sample numbers. Not this bakery.',
  visits: 40,
  itemViews: 18,
  addToCart: 7,
  checkoutStarts: 4,
  orders: 2,
  devOrders: 0,
  revenueCents: 12800,
  weekRevenueCents: 6400,
  monthRevenueCents: 12800,
  averageCents: 6400,
  pendingOrders: 2,
  topItems: [{ name: 'Sample cake', count: 2 }],
  noticeDays: 6,
  repeatCustomers: 1,
};

export default function AnalyticsPage() {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [showSample, setShowSample] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadSummary().then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function onLogin(event: FormEvent) {
    event.preventDefault();
    setLoginError('');
    const response = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (!response.ok) {
      setLoginError('That password did not work.');
      return;
    }
    setPassword('');
    setState(await loadSummary());
  }

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-10 sm:px-6">
      <p className="text-sm text-[var(--color-text-muted)]">{bakeryName()}</p>
      <h1 className="section-title mt-1 text-4xl">How the shop is doing</h1>
      <p className="mt-3 text-sm text-[var(--color-text-muted)]">
        Owners only. Patrick and Ginny use the same owner password. Separate sign-ins are available only for emails listed in OWNER_EMAILS.
      </p>
      {state.kind === 'loading' ? <p className="mt-8">Loading the report…</p> : null}
      {state.kind === 'error' ? <p className="mt-8 text-red-700">{state.message}</p> : null}
      {state.kind === 'locked' ? (
        <form onSubmit={onLogin} className="mt-8 max-w-sm">
          <label className="block text-sm">
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 w-full rounded-xl px-4 py-3"
              placeholder="Enter password"
            />
          </label>
          <button type="submit" className="btn-primary mt-4 min-h-12 rounded-full px-5">
            Open the report
          </button>
          {loginError ? <p className="mt-3 text-sm text-red-700">{loginError}</p> : null}
        </form>
      ) : null}
      {state.kind === 'ready' ? <Report summary={state.summary} /> : null}
      <section className="mt-12 border-t border-[var(--color-border)] pt-6">
        <button type="button" className="text-sm underline" onClick={() => setShowSample((value) => !value)}>
          {showSample ? 'Hide sample layout' : 'Show a sample layout'}
        </button>
        {showSample ? (
          <div className="mt-4">
            <Report summary={SAMPLE} />
          </div>
        ) : null}
      </section>
      <p className="mt-8 text-sm">
        <Link href="/admin" className="underline">Menu editor</Link>
        {' · '}
        <Link href="/" className="underline">Customer site</Link>
      </p>
    </main>
  );
}

async function loadSummary(): Promise<LoadState> {
  try {
    const response = await fetch('/api/analytics/summary', { cache: 'no-store' });
    if (response.status === 401) return { kind: 'locked' };
    if (!response.ok) return { kind: 'error', message: 'The report could not be loaded.' };
    const summary = (await response.json()) as AnalyticsSummary;
    if (!summary || (summary.source !== 'file' && summary.source !== 'none')) {
      return { kind: 'error', message: 'The report came back in an unexpected shape.' };
    }
    return { kind: 'ready', summary };
  } catch {
    return { kind: 'error', message: 'The report could not be loaded.' };
  }
}

function money(cents: number | null): string {
  if (cents === null) return 'Unavailable';
  return `$${(cents / 100).toFixed(2)}`;
}

function count(value: number | null): string {
  if (value === null) return 'Unavailable';
  return String(value);
}

function Report({ summary }: { summary: AnalyticsSummary }) {
  return (
    <div className="mt-8 space-y-8">
      <p className="text-sm text-[var(--color-text-muted)]">{summary.note}</p>
      <section>
        <h2 className="text-lg font-medium">Visits and funnel</h2>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
          <Stat label="Visits" value={count(summary.visits)} />
          <Stat label="Item views" value={count(summary.itemViews)} />
          <Stat label="Added to cart" value={count(summary.addToCart)} />
          <Stat label="Checkouts started" value={count(summary.checkoutStarts)} />
        </dl>
      </section>
      <section>
        <h2 className="text-lg font-medium">Orders and revenue</h2>
        <p className="mt-2 text-sm text-[var(--color-text-muted)]">
          Revenue is items plus delivery, before estimated tax. Practice orders are not included in revenue.
        </p>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
          <Stat label="Square or recorded orders" value={count(summary.orders)} />
          <Stat label="Practice orders" value={count(summary.devOrders)} />
          <Stat label="Pending review" value={count(summary.pendingOrders)} />
          <Stat label="Revenue" value={money(summary.revenueCents)} />
          <Stat label="Last 7 days" value={money(summary.weekRevenueCents)} />
          <Stat label="This month" value={money(summary.monthRevenueCents)} />
          <Stat label="Average order" value={money(summary.averageCents)} />
          <Stat label="Typical notice" value={summary.noticeDays === null ? 'Unavailable' : `${summary.noticeDays} days`} />
          <Stat label="Repeat customers" value={count(summary.repeatCustomers)} />
        </dl>
      </section>
      <section>
        <h2 className="text-lg font-medium">Popular items</h2>
        {summary.topItems === null ? <p className="mt-2 text-sm">Unavailable</p> : null}
        {summary.topItems && summary.topItems.length === 0 ? <p className="mt-2 text-sm">No items recorded yet.</p> : null}
        {summary.topItems && summary.topItems.length > 0 ? (
          <ul className="mt-2 space-y-1 text-sm">
            {summary.topItems.map((item) => (
              <li key={item.name} className="flex justify-between">
                <span>{item.name}</span>
                <span className="tabular-nums">{item.count}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[var(--color-text-muted)]">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
