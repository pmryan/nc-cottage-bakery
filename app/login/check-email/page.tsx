import Link from 'next/link';
import { brandEmoji } from '@/lib/site';

export default function CheckEmailPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8F4EC] px-6">
      <div className="max-w-md w-full text-center">
        <div className="mx-auto mb-3 h-12 w-12 rounded-full bg-[#5C6B57] flex items-center justify-center text-white text-3xl">
          {brandEmoji()}
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">Check your email</h1>
        <div className="mt-6 bg-white rounded-3xl border border-[#D4C5B0] p-8 space-y-3 text-[#5C4636]">
          <p>If that address can receive mail, a sign-in link is on the way.</p>
          <p className="text-sm">The link expires in 15 minutes and works only once.</p>
        </div>
        <Link href="/login" className="inline-block mt-6 text-sm text-[#5C6B57]">
          ← Use a different email
        </Link>
      </div>
    </div>
  );
}
