'use client';

import { FormEvent, useEffect, useState } from 'react';

type Owner = { id: string; name: string; ready: boolean };

export function OwnerLogin({ onSuccess }: { onSuccess: () => void }) {
  const [owners, setOwners] = useState<Owner[]>([]);
  const [passwords, setPasswords] = useState<Record<string, string>>({});
  const [shared, setShared] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      fetch('/api/admin/owners')
        .then((response) => (response.ok ? response.json() : { owners: [] }))
        .then((data: { owners?: Owner[] }) => setOwners(Array.isArray(data.owners) ? data.owners : []))
        .catch(() => setOwners([]));
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  async function submit(event: FormEvent, ownerId?: string) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const password = ownerId ? passwords[ownerId] || '' : shared;
    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ password, ownerId }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(typeof data.error === 'string' ? data.error : 'That password did not work.');
        return;
      }
      setShared('');
      setPasswords({});
      onSuccess();
    } catch {
      setError('Sign-in could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-8 space-y-6">
      {owners.map((owner) => (
        <form key={owner.id} onSubmit={(event) => submit(event, owner.id)}>
          <label className="block text-sm">
            {owner.name}
            <input
              type="password"
              autoComplete="current-password"
              value={passwords[owner.id] || ''}
              onChange={(event) => setPasswords((current) => ({ ...current, [owner.id]: event.target.value }))}
              placeholder={`Password for ${owner.name}`}
              className="mt-1 w-full rounded-xl border border-[#D4C5B0] px-4 py-3"
            />
          </label>
          {!owner.ready ? (
            <p className="mt-1 text-xs text-[#6B5F52]">{owner.name}&apos;s own sign-in is not set up yet.</p>
          ) : null}
          <button type="submit" disabled={busy} className="mt-3 min-h-11 w-full rounded-full bg-[#5C6B57] text-sm font-medium text-white disabled:opacity-60">
            Sign in as {owner.name}
          </button>
        </form>
      ))}
      <form onSubmit={(event) => submit(event)}>
        <label className="block text-sm">
          Bakery password
          <input
            type="password"
            value={shared}
            onChange={(event) => setShared(event.target.value)}
            placeholder="Enter password"
            className="mt-1 w-full rounded-xl border border-[#D4C5B0] px-4 py-3"
          />
        </label>
        <button type="submit" disabled={busy} className="mt-3 min-h-11 w-full rounded-full border border-[#D4C5B0] text-sm font-medium disabled:opacity-60">
          {busy ? 'Checking...' : 'Enter Editor'}
        </button>
      </form>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <p className="text-center text-xs text-[#6B5F52]">
        For the bakery owners. The shared bakery password keeps working until each person has their own.
      </p>
    </div>
  );
}
