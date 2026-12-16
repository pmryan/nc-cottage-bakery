'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export function AdminSignInGate() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/admin/login?next=/admin');
  }, [router]);
  return <p className="p-8">Opening admin sign-in…</p>;
}
