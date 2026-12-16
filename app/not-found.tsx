import Link from 'next/link';
import { bakeryName } from '@/lib/site';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6">
      <h1 className="section-title text-4xl">Page not found</h1>
      <p className="mt-4 text-[var(--color-text-muted)]">
        {bakeryName()} does not have a page at this address.
      </p>
      <Link href="/" className="btn-primary mt-6 inline-flex min-h-12 w-fit items-center rounded-full px-5">
        Back to the menu
      </Link>
    </main>
  );
}
