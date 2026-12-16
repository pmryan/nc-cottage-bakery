import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/types';
import { findAccount, findPasskey, MAX_PASSKEYS, type AdminDirectory } from './admin-accounts';
import { getSecret } from './secrets';
import { bakeryName } from './site';

export const PASSKEY_COOKIE = 'bakery_passkey';
const CHALLENGE_TTL_SECONDS = 5 * 60;

type ChallengeKind = 'register' | 'login';

type Challenge = {
  v: 1;
  exp: number;
  kind: ChallengeKind;
  challenge: string;
  username?: string;
};

function signingKey(): string | null {
  return getSecret('AUTH_SECRET') || null;
}

function sign(payload: string, key: string): string {
  return createHmac('sha256', key).update(payload).digest('base64url');
}

function macEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length || left.length === 0) return false;
  return timingSafeEqual(left, right);
}

export function packChallenge(kind: ChallengeKind, challenge: string, username?: string, now = Date.now()): string | null {
  const key = signingKey();
  if (!key || challenge.length < 8 || challenge.length > 200) return null;
  const body: Challenge = {
    v: 1,
    exp: now + CHALLENGE_TTL_SECONDS * 1000,
    kind,
    challenge,
    username,
  };
  const payload = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  return `${payload}.${sign(payload, key)}`;
}

export function unpackChallenge(token: string | undefined, kind: ChallengeKind, now = Date.now()): Challenge | null {
  const key = signingKey();
  if (!key || !token) return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  if (!macEqual(parts[1], sign(parts[0], key))) return null;
  try {
    const data = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as Challenge;
    if (data.v !== 1 || data.kind !== kind || typeof data.challenge !== 'string') return null;
    if (typeof data.exp !== 'number' || data.exp <= now) return null;
    return data;
  } catch {
    return null;
  }
}

export function requestRp(request: Request): { rpID: string; origin: string } | null {
  const forwardedHost = request.headers.get('x-forwarded-host') || request.headers.get('host') || '';
  const host = forwardedHost.split(',')[0]?.trim().slice(0, 253) || '';
  if (!host || host.includes('/') || host.includes(' ')) return null;
  const hostname = host.split(':')[0];
  if (!hostname) return null;
  const protoHeader = request.headers.get('x-forwarded-proto');
  const proto = protoHeader ? protoHeader.split(',')[0].trim() : host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https';
  if (proto !== 'http' && proto !== 'https') return null;
  return { rpID: hostname, origin: `${proto}://${host}` };
}

export async function registrationOptions(rpID: string, username: string, directory: AdminDirectory) {
  const account = findAccount(directory, username);
  if (!account) return null;
  return generateRegistrationOptions({
    rpName: bakeryName().slice(0, 64),
    rpID,
    userID: account.id,
    userName: username,
    attestationType: 'none',
    excludeCredentials: account.passkeys.slice(0, MAX_PASSKEYS).map((key) => ({
      id: new Uint8Array(Buffer.from(key.id, 'base64url')),
      type: 'public-key',
    })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  });
}

export async function loginOptions(rpID: string) {
  return generateAuthenticationOptions({
    rpID,
    userVerification: 'required',
    timeout: 60_000,
  });
}

export async function checkRegistration(
  response: RegistrationResponseJSON,
  expected: { challenge: string; origin: string; rpID: string },
) {
  return verifyRegistrationResponse({
    response,
    expectedChallenge: expected.challenge,
    expectedOrigin: expected.origin,
    expectedRPID: expected.rpID,
    requireUserVerification: true,
  });
}

export async function checkLogin(
  response: AuthenticationResponseJSON,
  expected: { challenge: string; origin: string; rpID: string },
  directory: AdminDirectory,
) {
  const found = findPasskey(directory, response.id);
  if (!found) return null;
  const key = found.account.passkeys[found.index];
  const verified = await verifyAuthenticationResponse({
    response,
    expectedChallenge: expected.challenge,
    expectedOrigin: expected.origin,
    expectedRPID: expected.rpID,
    requireUserVerification: true,
    authenticator: {
      credentialID: new Uint8Array(Buffer.from(key.id, 'base64url')),
      credentialPublicKey: new Uint8Array(Buffer.from(key.publicKey, 'base64url')),
      counter: key.counter,
    },
  });
  return { verified, found };
}
