'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { startRegistration } from '@simplewebauthn/browser';

type AccountRow = { username: string; passkeys: number };
type PasskeyRow = { createdAt: string };

export function AdminAccountsPanel() {
  const [username, setUsername] = useState('');
  const [note, setNote] = useState('');
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [passkeys, setPasskeys] = useState<PasskeyRow[]>([]);
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function reload() {
    const response = await fetch('/api/admin/accounts', { cache: 'no-store' });
    if (!response.ok) return;
    const data = await response.json();
    setUsername(typeof data.username === 'string' ? data.username : '');
    setNote(typeof data.note === 'string' ? data.note : '');
    setAccounts(Array.isArray(data.accounts) ? data.accounts.slice(0, 12) : []);
    setPasskeys(Array.isArray(data.passkeys) ? data.passkeys.slice(0, 5) : []);
  }

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      reload().catch(() => undefined);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  async function addPasskey() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const optionsResponse = await fetch('/api/admin/passkey/register/options', { method: 'POST' });
      const options = await optionsResponse.json();
      if (!optionsResponse.ok) {
        setError(typeof options.error === 'string' ? options.error : 'A passkey could not be started.');
        return;
      }
      const attestation = await startRegistration({ optionsJSON: options });
      const saved = await fetch('/api/admin/passkey/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(attestation),
      });
      const data = await saved.json().catch(() => ({}));
      if (!saved.ok) {
        setError(typeof data.error === 'string' ? data.error : 'The passkey could not be saved.');
        return;
      }
      await reload();
    } catch {
      setError('The passkey was not added.');
    } finally {
      setBusy(false);
    }
  }

  async function addAdmin(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/admin/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: newName, password: newPassword }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(typeof data.error === 'string' ? data.error : 'The admin could not be added.');
        return;
      }
      setNewName('');
      setNewPassword('');
      await reload();
    } catch {
      setError('The admin could not be added.');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.push('/admin/login');
  }

  return (
    <section className="mb-8 rounded-3xl border border-[#D4C5B0] bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium">Admins</h2>
          <p className="mt-1 text-sm text-[#5C4636]">
            {username ? `Signed in as ${username}. ` : ''}
            A username and password, or a passkey, opens the menu and the shop report.
          </p>
          {note ? <p className="mt-1 text-sm text-[#5C4636]">{note}</p> : null}
        </div>
        <button type="button" onClick={signOut} className="min-h-11 rounded-full border border-[#D4C5B0] px-4 text-sm">
          Sign out
        </button>
      </div>
      <ul className="mt-4 space-y-1 text-sm">
        {accounts.map((account) => (
          <li key={account.username}>
            {account.username}
            {account.passkeys > 0 ? ` · ${account.passkeys} passkey${account.passkeys === 1 ? '' : 's'}` : ''}
          </li>
        ))}
      </ul>
      <div className="mt-4">
        <p className="text-sm text-[#5C4636]">
          {passkeys.length === 0 ? 'No passkey on this sign-in yet.' : `${passkeys.length} passkey${passkeys.length === 1 ? '' : 's'} on this sign-in.`}
        </p>
        <button
          type="button"
          onClick={addPasskey}
          disabled={busy}
          className="mt-2 min-h-11 rounded-full bg-[#5C6B57] px-4 text-sm font-medium text-white disabled:opacity-60"
        >
          Add a passkey
        </button>
      </div>
      <form onSubmit={addAdmin} className="mt-6 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="block text-sm">
          New username
          <input
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            autoComplete="off"
            className="mt-1 w-full rounded-xl border border-[#D4C5B0] px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          New password
          <input
            type="password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            autoComplete="new-password"
            className="mt-1 w-full rounded-xl border border-[#D4C5B0] px-3 py-2"
          />
        </label>
        <button type="submit" disabled={busy} className="min-h-11 rounded-full border border-[#D4C5B0] px-4 text-sm disabled:opacity-60">
          Add admin
        </button>
      </form>
      {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
    </section>
  );
}
