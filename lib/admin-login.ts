import { randomBytes } from 'node:crypto';
import {
  type AdminAccount,
  type AdminDirectory,
  MAX_PASSWORD,
  addAccount,
  findAccount,
  hashPassword,
  normalizeUsername,
  verifyPassword,
} from './admin-accounts';
import { bootstrapUsername, loadDirectory, saveDirectory, tenantKey } from './admin-directory';
import { getSecret } from './secrets';
import { secretsEqual } from './admin-auth';

export type LoginResult =
  | { ok: true; username: string }
  | { ok: false; status: number; error: string };

async function rejectPassword(password: string, sample: string | null): Promise<LoginResult> {
  if (sample) await verifyPassword(password, sample);
  return { ok: false, status: 401, error: 'That username or password did not work.' };
}

async function acceptBootstrap(
  tenant: string,
  directory: AdminDirectory,
  username: string,
  password: string,
): Promise<LoginResult> {
  const passwordHash = await hashPassword(password);
  if (!passwordHash) return { ok: false, status: 401, error: 'That username or password did not work.' };
  const account: AdminAccount = {
    id: randomBytes(9).toString('base64url'),
    username,
    passwordHash,
    passkeys: [],
    createdAt: new Date().toISOString(),
  };
  const next = addAccount(directory, account);
  if (next) await saveDirectory(tenant, next);
  return { ok: true, username };
}

export async function loginWithPassword(rawUsername: string, password: string): Promise<LoginResult> {
  const username = normalizeUsername(rawUsername);
  if (!username || password.length < 1 || password.length > MAX_PASSWORD) {
    return { ok: false, status: 401, error: 'That username or password did not work.' };
  }
  const loaded = await loadDirectory(tenantKey());
  if (!loaded) return { ok: false, status: 503, error: 'Admin sign-in could not be checked.' };
  const account = findAccount(loaded.directory, username);
  if (account) {
    const match = await verifyPassword(password, account.passwordHash);
    if (!match) return rejectPassword(password, null);
    return { ok: true, username };
  }
  const bootstrap = getSecret('ADMIN_PASSWORD');
  const first = loaded.directory.accounts.length === 0 && username === bootstrapUsername() && Boolean(bootstrap);
  if (first && bootstrap && secretsEqual(password, bootstrap)) {
    return acceptBootstrap(tenantKey(), loaded.directory, username, password);
  }
  const sample = loaded.directory.accounts[0]?.passwordHash || null;
  if (!bootstrap && loaded.directory.accounts.length === 0) {
    return { ok: false, status: 503, error: 'Admin sign-in is not set up yet.' };
  }
  return rejectPassword(password, sample);
}
