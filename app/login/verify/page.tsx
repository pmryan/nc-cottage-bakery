'use client';

import { EMAIL_LINK_PROVIDER, safeCallbackUrl } from '@/lib/email-login-shared';
import { signIn } from 'next-auth/react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';

function VerifyInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const callbackUrl = safeCallbackUrl(searchParams.get('callbackUrl'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(token ? '' : 'This sign-in link is missing or incomplete.');

  async function confirm() {
    if (busy || !token) return;
    setBusy(true);
    setError('');
    try {
      const result = await signIn(EMAIL_LINK_PROVIDER, { token, callbackUrl, redirect: false });
      if (result?.ok) {
        window.location.replace(callbackUrl);
        return;
      }
      setError('This sign-in link is invalid or has expired. Request a new one.');
    } catch {
      setError('Could not complete sign-in. Request a new link.');
    } finally {
      setBusy(false);
    }
  }

  if (error && !token) {
    return (
      <div className="text-center space-y-4">
        <p className="text-[#5C4636]">{error}</p>
        <Link href="/login" className="inline-block bg-[#5C6B57] text-white px-6 py-3 rounded-2xl">
          Request a new link
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl border border-[#D4C5B0] p-8 text-center space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Finish signing in</h1>
      <p className="text-[#5C4636]">
        This confirms the email link in this browser. Links expire in 15 minutes and work once.
      </p>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button
        type="button"
        onClick={confirm}
        disabled={busy || !token}
        className="w-full h-12 rounded-2xl bg-[#5C6B57] text-white font-medium disabled:opacity-60"
      >
        {busy ? 'Signing you in...' : 'Continue to your account'}
      </button>
      <Link href="/login" className="inline-block text-sm text-[#5C6B57]">
        Request a new link
      </Link>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8F4EC] px-6">
      <div className="max-w-md w-full">
        <Suspense fallback={<p className="text-center text-[#5C4636]">Loading sign-in...</p>}>
          <VerifyInner />
        </Suspense>
      </div>
    </div>
  );
}
