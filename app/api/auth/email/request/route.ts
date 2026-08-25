import { NextResponse } from 'next/server';
import {
  allowDevMagicLink,
  canSendEmail,
  clientIp,
  createMagicToken,
  isAllowedOrigin,
  isRateLimited,
  magicLinkUrl,
  normalizeEmail,
  safeCallbackUrl,
  sendMagicLinkEmail,
} from '@/lib/email-login';
import { getSecret } from '@/lib/secrets';

export const runtime = 'nodejs';

const GENERIC_OK = {
  ok: true as const,
  message: 'If that email can receive mail, a sign-in link is on the way. It expires in 15 minutes.',
};

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 403 });
  }
  if (!getSecret('AUTH_SECRET')) {
    return NextResponse.json(
      { error: 'Email sign-in is not configured. Set AUTH_SECRET first.' },
      { status: 503 }
    );
  }

  let body: { email?: unknown; callbackUrl?: unknown; website?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  // Honeypot for bots. Same success message, no email sent.
  if (typeof body.website === 'string' && body.website.trim()) {
    return NextResponse.json(GENERIC_OK);
  }

  const email = typeof body.email === 'string' ? normalizeEmail(body.email) : null;
  if (!email) {
    return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
  }

  const ip = clientIp(request);
  if (isRateLimited(email, ip)) {
    return NextResponse.json(
      { error: 'Please wait a few minutes before requesting another sign-in link.' },
      { status: 429 }
    );
  }

  const callbackUrl = safeCallbackUrl(body.callbackUrl);
  const token = createMagicToken(email);
  const link = magicLinkUrl(request, token, callbackUrl);

  if (canSendEmail()) {
    try {
      await sendMagicLinkEmail(email, link);
    } catch {
      return NextResponse.json(
        { error: 'Could not send the sign-in email. Try again in a few minutes.' },
        { status: 502 }
      );
    }
  } else if (!allowDevMagicLink()) {
    return NextResponse.json(
      {
        error:
          'Email sign-in is not configured. Add the Gmail app password in /admin → Connectors.',
      },
      { status: 503 }
    );
  } else {
    console.info(`[email-login] Gmail SMTP is not configured. Dev sign-in link for ${email}: ${link}`);
  }

  return NextResponse.json({
    ...GENERIC_OK,
    ...(allowDevMagicLink() && !canSendEmail() ? { devLink: link } : {}),
  });
}
