'use client';

import { EMAIL_LINK_PROVIDER } from '@/lib/email-login-shared';
import { bakeryName, brandEmoji } from '@/lib/site';
import { getProviders, signIn } from 'next-auth/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

type LoginProvider = { id: string; name: string };

const PROVIDER_ORDER = ['google', 'apple', 'facebook', 'github', 'twitter'];

const PROVIDER_LABEL: Record<string, string> = {
  google: 'Continue with Google',
  apple: 'Continue with Apple',
  facebook: 'Continue with Facebook / Instagram',
  github: 'Continue with GitHub',
  twitter: 'Continue with X (Twitter)',
};

export function LoginForm({ initialError }: { initialError?: string }) {
  const [providers, setProviders] = useState<Record<string, LoginProvider> | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError || '');
  const router = useRouter();

  useEffect(() => {
    getProviders()
      .then((result) => {
        if (!result) {
          setProviders(null);
          return;
        }
        const mapped: Record<string, LoginProvider> = {};
        for (const provider of Object.values(result)) {
          if (provider.id === EMAIL_LINK_PROVIDER) continue;
          mapped[provider.id] = { id: provider.id, name: provider.name };
        }
        setProviders(mapped);
      })
      .finally(() => setLoaded(true));
  }, []);

  const enabled = Object.values(providers || {}).sort((a, b) => {
    const aIndex = PROVIDER_ORDER.indexOf(a.id);
    const bIndex = PROVIDER_ORDER.indexOf(b.id);
    return (aIndex === -1 ? 99 : aIndex) - (bIndex === -1 ? 99 : bIndex);
  });

  async function sendLink(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const formData = new FormData(event.currentTarget);
    const submittedEmail = String(formData.get('email') || email);
    const submittedWebsite = String(formData.get('website') || website);
    try {
      const res = await fetch('/api/auth/email/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: submittedEmail,
          callbackUrl: '/account',
          website: submittedWebsite,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === 'string' ? data.error : 'Could not send a sign-in link.');
        return;
      }
      router.push('/login/check-email');
    } catch {
      setError('Could not send a sign-in link.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8F4EC] px-6">
      <div className="max-w-md w-full">
        <div className="text-center mb-8">
          <div className="mx-auto mb-3 h-12 w-12 rounded-full bg-[#5C6B57] flex items-center justify-center text-white text-3xl">
            {brandEmoji()}
          </div>
          <h1 className="text-3xl font-semibold tracking-tight">{bakeryName()}</h1>
          <p className="text-[#5C4636] mt-1">Sign in to view your orders &amp; save preferences</p>
        </div>

        <div className="bg-white rounded-3xl border border-[#D4C5B0] p-8 space-y-4">
          <form onSubmit={sendLink} className="relative space-y-3">
            <label className="block">
              <span className="text-sm text-[#5C4636]">Email</span>
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-2xl border border-[#D4C5B0] px-4 py-3"
              />
            </label>
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
              className="absolute h-0 w-0 opacity-0 pointer-events-none"
              style={{ left: '-9999px' }}
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full h-12 rounded-2xl bg-[#5C6B57] text-white font-medium disabled:opacity-60"
            >
              {busy ? 'Sending link...' : 'Email me a sign-in link'}
            </button>
          </form>
          {error && <p className="text-sm text-red-700 text-center">{error}</p>}
          <p className="text-xs text-[#6B5F52] text-center">
            We’ll email a one-time link that expires in 15 minutes. No password to remember.
          </p>

          {loaded && enabled.length > 0 && (
            <>
              <div className="flex items-center gap-3 pt-2">
                <div className="h-px flex-1 bg-[#E6DCCD]" />
                <span className="text-xs uppercase tracking-wide text-[#6B5F52]">or</span>
                <div className="h-px flex-1 bg-[#E6DCCD]" />
              </div>
              {enabled.map((provider) => (
                <button
                  key={provider.id}
                  type="button"
                  onClick={() => signIn(provider.id, { callbackUrl: '/account' })}
                  className="w-full flex items-center justify-center gap-3 h-12 rounded-2xl border border-[#D4C5B0] hover:bg-[#F8F4EC] font-medium whitespace-nowrap px-4"
                >
                  {PROVIDER_LABEL[provider.id] || `Continue with ${provider.name}`}
                </button>
              ))}
            </>
          )}
        </div>

        <p className="text-center text-xs text-[#6B5F52] mt-6">
          We only use your account to show you your order history and status.
        </p>

        <div className="text-center mt-4">
          <Link href="/" className="text-sm text-[#5C6B57]">
            ← Back to menu
          </Link>
        </div>
      </div>
    </div>
  );
}
