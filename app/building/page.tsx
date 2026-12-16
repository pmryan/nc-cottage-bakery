import type { Metadata } from 'next';
import { bakeryName, profile } from '@/lib/site';

export const metadata: Metadata = {
  title: `${bakeryName()} | Site build in progress`,
  description: `${bakeryName()} is still building this website. Online ordering is not open yet.`,
  robots: { index: false, follow: false },
};

export default function BuildingPage() {
  return (
    <main className="flex min-h-screen flex-col bg-[var(--color-bg)] text-[var(--color-text)]">
      <header className="px-6 py-5">
        <div className="font-semibold">{bakeryName()}</div>
        {profile.location ? <div className="text-sm text-[var(--color-text-muted)]">{profile.location}</div> : null}
      </header>
      <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-6 py-16">
        <p className="text-sm text-[var(--color-primary)]">Site build in progress</p>
        <h1 className="section-title mt-3 text-5xl leading-none sm:text-6xl">{bakeryName()}</h1>
        <p className="mt-6 text-xl text-[var(--color-text-muted)]">
          We are still building this website. Online ordering is not open, and nothing here can be purchased yet.
        </p>
        {profile.email ? (
          <a href={`mailto:${profile.email}`} className="btn-primary mt-8 inline-flex min-h-12 w-fit items-center rounded-full px-6">
            Email {profile.email}
          </a>
        ) : null}
      </section>
    </main>
  );
}
