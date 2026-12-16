'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { startAuthentication } from '@simplewebauthn/browser';
import { bakeryName, brandEmoji } from '@/lib/site';

function nextPath(): '/admin' | '/analytics' {
  const value = new URLSearchParams(window.location.search).get('next');
  return value === '/analytics' ? '/analytics' : '/admin';
}

export default function AdminLoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function signIn(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(typeof data.error === 'string' ? data.error : 'That username or password did not work.');
        return;
      }
      setPassword('');
      router.push(nextPath());
    } catch {
      setError('Sign-in could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  async function usePasskey() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const optionsResponse = await fetch('/api/admin/passkey/login/options', { method: 'POST' });
      const options = await optionsResponse.json();
      if (!optionsResponse.ok) {
        setError(typeof options.error === 'string' ? options.error : 'A passkey could not be started.');
        return;
      }
      const assertion = await startAuthentication({ optionsJSON: options });
      const response = await fetch('/api/admin/passkey/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(assertion),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(typeof data.error === 'string' ? data.error : 'That passkey did not work.');
        return;
      }
      router.push(nextPath());
    } catch {
      setError('The passkey was not used.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8F4EC] p-6">
      <div className="w-full max-w-sm rounded-3xl border border-[#D4C5B0] bg-white p-8">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#5C6B57] text-2xl text-white">
            {brandEmoji()}
          </div>
          <p className="text-sm text-[#5C4636]">{bakeryName()}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Admin sign-in</h1>
        </div>
        <form onSubmit={signIn} className="mt-6 space-y-4">
          <label className="block text-sm">
            Username
            <input
              name="username"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D4C5B0] px-4 py-3"
            />
          </label>
          <label className="block text-sm">
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D4C5B0] px-4 py-3"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 w-full rounded-full bg-[#5C6B57] text-sm font-medium text-white disabled:opacity-60"
          >
            {busy ? 'Checking...' : 'Sign in'}
          </button>
        </form>
        <button
          type="button"
          onClick={usePasskey}
          disabled={busy}
          className="mt-3 min-h-11 w-full rounded-full border border-[#D4C5B0] text-sm font-medium disabled:opacity-60"
        >
          Use a passkey
        </button>
        {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
        <p className="mt-4 text-center text-xs text-[#6B5F52]">
          For people who run this bakery. A username and password, or a passkey, opens the menu and the shop report.
        </p>
        <p className="mt-6 text-center">
          <Link href="/" className="text-sm text-[#5C6B57] underline">Back to the shop</Link>
        </p>
      </div>
    </main>
  );
}
