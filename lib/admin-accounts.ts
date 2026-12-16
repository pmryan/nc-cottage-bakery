import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function scryptAsync(password: string, salt: Buffer, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, SCRYPT, (error, derived) => {
      if (error || !derived) reject(error || new Error('password hash failed'));
      else resolve(derived);
    });
  });
}

export const MAX_ACCOUNTS = 12;
export const MAX_PASSKEYS = 5;
export const MIN_NEW_PASSWORD = 10;
export const MAX_PASSWORD = 200;

export type AdminPasskey = {
  id: string;
  publicKey: string;
  counter: number;
  createdAt: string;
};

export type AdminAccount = {
  id: string;
  username: string;
  passwordHash: string;
  passkeys: AdminPasskey[];
  createdAt: string;
};

export type AdminDirectory = {
  v: 1;
  accounts: AdminAccount[];
};

export function emptyDirectory(): AdminDirectory {
  return { v: 1, accounts: [] };
}

export function normalizeUsername(raw: string): string | null {
  const value = raw.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(value)) return null;
  return value;
}

export function safeAdminNext(value: string | null | undefined): '/admin' | '/analytics' {
  return value === '/analytics' ? '/analytics' : '/admin';
}

export async function hashPassword(password: string): Promise<string | null> {
  if (password.length < 8 || password.length > MAX_PASSWORD) return null;
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 32);
  if (hash.length !== 32) return null;
  return `scrypt$16384$8$1$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (password.length < 1 || password.length > MAX_PASSWORD) return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  if (parts[1] !== '16384' || parts[2] !== '8' || parts[3] !== '1') return false;
  const salt = Buffer.from(parts[4], 'base64url');
  const expected = Buffer.from(parts[5], 'base64url');
  if (salt.length < 8 || salt.length > 64 || expected.length !== 32) return false;
  const actual = await scryptAsync(password, salt, 32);
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export function findAccount(directory: AdminDirectory, username: string): AdminAccount | null {
  const limit = Math.min(directory.accounts.length, MAX_ACCOUNTS);
  for (let i = 0; i < limit; i++) {
    if (directory.accounts[i].username === username) return directory.accounts[i];
  }
  return null;
}

export function findPasskey(
  directory: AdminDirectory,
  credentialId: string,
): { account: AdminAccount; index: number } | null {
  const accounts = Math.min(directory.accounts.length, MAX_ACCOUNTS);
  for (let i = 0; i < accounts; i++) {
    const keys = directory.accounts[i].passkeys;
    const keyLimit = Math.min(keys.length, MAX_PASSKEYS);
    for (let j = 0; j < keyLimit; j++) {
      if (keys[j].id === credentialId) return { account: directory.accounts[i], index: j };
    }
  }
  return null;
}

export function rememberPasskey(
  directory: AdminDirectory,
  username: string,
  passkey: AdminPasskey,
): AdminDirectory | null {
  const account = findAccount(directory, username);
  if (!account || account.passkeys.length >= MAX_PASSKEYS) return null;
  const accounts: AdminAccount[] = [];
  const limit = Math.min(directory.accounts.length, MAX_ACCOUNTS);
  for (let i = 0; i < limit; i++) {
    const current = directory.accounts[i];
    if (current.username !== username) {
      accounts.push(current);
      continue;
    }
    accounts.push({ ...current, passkeys: [...current.passkeys, passkey] });
  }
  return { v: 1, accounts };
}

export function setPasskeyCounter(
  directory: AdminDirectory,
  username: string,
  index: number,
  counter: number,
): AdminDirectory {
  const accounts: AdminAccount[] = [];
  const limit = Math.min(directory.accounts.length, MAX_ACCOUNTS);
  for (let i = 0; i < limit; i++) {
    const current = directory.accounts[i];
    if (current.username !== username) {
      accounts.push(current);
      continue;
    }
    const passkeys: AdminPasskey[] = [];
    const keyLimit = Math.min(current.passkeys.length, MAX_PASSKEYS);
    for (let j = 0; j < keyLimit; j++) {
      passkeys.push(j === index ? { ...current.passkeys[j], counter } : current.passkeys[j]);
    }
    accounts.push({ ...current, passkeys });
  }
  return { v: 1, accounts };
}

export function addAccount(directory: AdminDirectory, account: AdminAccount): AdminDirectory | null {
  if (directory.accounts.length >= MAX_ACCOUNTS) return null;
  if (findAccount(directory, account.username)) return null;
  return { v: 1, accounts: [...directory.accounts, account] };
}

function passkey(value: unknown): AdminPasskey | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<AdminPasskey>;
  if (typeof raw.id !== 'string' || raw.id.length < 8 || raw.id.length > 256) return null;
  if (typeof raw.publicKey !== 'string' || raw.publicKey.length < 8 || raw.publicKey.length > 2000) return null;
  if (typeof raw.counter !== 'number' || !Number.isInteger(raw.counter) || raw.counter < 0) return null;
  if (typeof raw.createdAt !== 'string' || raw.createdAt.length > 40) return null;
  return { id: raw.id, publicKey: raw.publicKey, counter: raw.counter, createdAt: raw.createdAt };
}

function account(value: unknown): AdminAccount | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<AdminAccount>;
  if (typeof raw.id !== 'string' || raw.id.length < 4 || raw.id.length > 40) return null;
  if (typeof raw.username !== 'string' || !normalizeUsername(raw.username)) return null;
  if (typeof raw.passwordHash !== 'string' || raw.passwordHash.length > 300) return null;
  if (typeof raw.createdAt !== 'string' || raw.createdAt.length > 40) return null;
  if (!Array.isArray(raw.passkeys)) return null;
  const passkeys: AdminPasskey[] = [];
  const limit = Math.min(raw.passkeys.length, MAX_PASSKEYS);
  for (let i = 0; i < limit; i++) {
    const key = passkey(raw.passkeys[i]);
    if (key) passkeys.push(key);
  }
  return {
    id: raw.id,
    username: raw.username,
    passwordHash: raw.passwordHash,
    passkeys,
    createdAt: raw.createdAt,
  };
}

export function parseDirectory(text: string): AdminDirectory {
  if (!text || text.length > 48_000) return emptyDirectory();
  try {
    const parsed = JSON.parse(text) as { v?: unknown; accounts?: unknown };
    if (parsed.v !== 1 || !Array.isArray(parsed.accounts)) return emptyDirectory();
    const accounts: AdminAccount[] = [];
    const limit = Math.min(parsed.accounts.length, MAX_ACCOUNTS);
    for (let i = 0; i < limit; i++) {
      const next = account(parsed.accounts[i]);
      if (next && !findAccount({ v: 1, accounts }, next.username)) accounts.push(next);
    }
    return { v: 1, accounts };
  } catch {
    return emptyDirectory();
  }
}
