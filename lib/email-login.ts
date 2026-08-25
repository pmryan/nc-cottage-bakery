import { createHash, createHmac, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { secretsEqual } from './admin-auth';
import { bakeryName, brandEmoji } from './site';
import { canWriteLocalSecrets, getSecret, isUsableSecret, publicOrigin } from './secrets';

export { EMAIL_LINK_PROVIDER, safeCallbackUrl } from './email-login-shared';
const TOKEN_TTL_MS = 15 * 60 * 1000;
const EMAIL_WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_EMAIL = 3;
const MAX_PER_IP = 10;
const USED_PATH = path.join(process.cwd(), '.data', 'used-email-tokens.json');

const emailHits = new Map<string, number[]>();
const ipHits = new Map<string, number[]>();
let usedTokens = new Map<string, number>();

export function normalizeEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  if (!email || email.length > 254) return null;
  if (!/^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/i.test(email)) return null;
  return email;
}

function signingKey(): string | null {
  return getSecret('AUTH_SECRET') || null;
}

function hmac(value: string, key: string): string {
  return createHmac('sha256', key).update(value).digest('base64url');
}

function hashKey(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function prune(timestamps: number[], now: number): number[] {
  return timestamps.filter((time) => now - time < EMAIL_WINDOW_MS);
}

function tooMany(map: Map<string, number[]>, key: string, limit: number, now: number): boolean {
  const next = prune(map.get(key) || [], now);
  if (next.length >= limit) {
    map.set(key, next);
    return true;
  }
  next.push(now);
  map.set(key, next);
  return false;
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]?.trim() || 'unknown';
  return request.headers.get('x-real-ip') || 'unknown';
}

export function isAllowedOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function isRateLimited(email: string, ip: string): boolean {
  const now = Date.now();
  const emailLimited = tooMany(emailHits, hashKey(email), MAX_PER_EMAIL, now);
  const ipLimited = tooMany(ipHits, hashKey(ip), MAX_PER_IP, now);
  return emailLimited || ipLimited;
}

function loadUsedTokens() {
  try {
    const parsed = JSON.parse(fs.readFileSync(USED_PATH, 'utf8')) as Record<string, number>;
    const now = Date.now();
    for (const [tokenHash, exp] of Object.entries(parsed)) {
      if (exp > now) usedTokens.set(tokenHash, exp);
    }
  } catch {
    // no on-disk store yet
  }
}

function persistUsedTokens() {
  if (!canWriteLocalSecrets()) return;
  try {
    fs.mkdirSync(path.dirname(USED_PATH), { recursive: true, mode: 0o700 });
    const now = Date.now();
    const payload: Record<string, number> = {};
    for (const [tokenHash, exp] of usedTokens) {
      if (exp > now) payload[tokenHash] = exp;
    }
    fs.writeFileSync(USED_PATH, JSON.stringify(payload), { encoding: 'utf8', mode: 0o600 });
  } catch {
    // in-memory used-set still applies for this process
  }
}

export function createMagicToken(email: string): string {
  const key = signingKey();
  if (!key) throw new Error('AUTH_SECRET is required to issue email sign-in links');
  const payload = Buffer.from(
    JSON.stringify({
      v: 1,
      email,
      exp: Date.now() + TOKEN_TTL_MS,
      nonce: randomBytes(16).toString('base64url'),
    }),
    'utf8'
  ).toString('base64url');
  return `v1.${payload}.${hmac(payload, key)}`;
}

export function consumeMagicToken(token: string): string | null {
  const key = signingKey();
  if (!key || !token.startsWith('v1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payload, mac] = parts;
  if (!payload || !mac || !secretsEqual(mac, hmac(payload, key))) return null;

  let data: { email?: string; exp?: number };
  try {
    data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (typeof data.email !== 'string' || typeof data.exp !== 'number') return null;
  if (data.exp < Date.now()) return null;
  const email = normalizeEmail(data.email);
  if (!email) return null;

  loadUsedTokens();
  const tokenHash = hashKey(token);
  if (usedTokens.has(tokenHash)) return null;
  usedTokens.set(tokenHash, data.exp);
  persistUsedTokens();
  return email;
}

function mailboxFrom(value: string | undefined): string | null {
  if (!value) return null;
  const angled = value.match(/<([^>]+)>/);
  return normalizeEmail(angled ? angled[1] : value);
}

export function smtpFromAddress(): string | undefined {
  const from = getSecret('EMAIL_FROM');
  if (isUsableSecret(from)) return from!.trim();
  const user = getSecret('EMAIL_SERVER_USER');
  if (isUsableSecret(user)) return user!.trim();
  return undefined;
}

export function canSendEmail(): boolean {
  const password = getSecret('EMAIL_SERVER_PASSWORD');
  const from = smtpFromAddress();
  const user = getSecret('EMAIL_SERVER_USER') || mailboxFrom(from);
  return Boolean(isUsableSecret(password) && isUsableSecret(user) && isUsableSecret(from));
}

export function allowDevMagicLink(): boolean {
  return process.env.NODE_ENV !== 'production' && !process.env.VERCEL;
}

function emailBodies(link: string) {
  const name = process.env.NEXT_PUBLIC_BAKERY_NAME || bakeryName();
  const text =
    `Sign in to ${name}\n\n` +
    `This link expires in 15 minutes and can be used once.\n\n${link}\n\n` +
    `If you did not request this, you can ignore this email.`;
  const html = `<!doctype html>
<html><body style="margin:0;background:#F8F4EC;font-family:Georgia,serif;color:#3F2A1E;">
  <div style="max-width:520px;margin:32px auto;background:#ffffff;border:1px solid #D4C5B0;border-radius:24px;padding:32px;">
    <div style="text-align:center;font-size:28px;">${brandEmoji()}</div>
    <h1 style="text-align:center;font-size:22px;margin:12px 0 8px;">Sign in to ${name}</h1>
    <p style="text-align:center;color:#5C4636;line-height:1.5;">
      Use this one-time link to view your orders. It expires in 15 minutes.
    </p>
    <p style="text-align:center;margin:28px 0;">
      <a href="${link}" style="display:inline-block;background:#5C6B57;color:#fff;text-decoration:none;padding:14px 24px;border-radius:999px;font-weight:600;">
        Sign in
      </a>
    </p>
    <p style="font-size:12px;color:#6B5F52;line-height:1.5;word-break:break-all;">
      If the button does not work, paste this URL into your browser:<br />${link}
    </p>
    <p style="font-size:12px;color:#6B5F52;">If you did not request this, you can ignore this email.</p>
  </div>
</body></html>`;
  return { text, html, subject: `Sign in to ${name}` };
}

export async function sendMagicLinkEmail(email: string, link: string): Promise<void> {
  const from = smtpFromAddress();
  const user = getSecret('EMAIL_SERVER_USER') || mailboxFrom(from);
  const password = getSecret('EMAIL_SERVER_PASSWORD');
  if (!from || !user || !password) {
    throw new Error('Email sign-in is not configured');
  }

  const host = getSecret('EMAIL_SERVER_HOST') || 'smtp.gmail.com';
  const port = Number(getSecret('EMAIL_SERVER_PORT') || '587');
  const { text, html, subject } = emailBodies(link);

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass: password },
  });

  try {
    await transporter.sendMail({ from, to: email, subject, text, html });
  } finally {
    transporter.close();
  }
}

export function magicLinkUrl(request: Request, token: string, callbackUrl: string): string {
  const url = new URL('/login/verify', publicOrigin(request));
  url.searchParams.set('token', token);
  url.searchParams.set('callbackUrl', callbackUrl);
  return url.toString();
}
