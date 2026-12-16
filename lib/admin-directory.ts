import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { get, put } from '@vercel/blob';
import { BlobNotFoundError } from '@vercel/blob';
import { Client } from 'pg';
import {
  type AdminAccount,
  type AdminDirectory,
  addAccount,
  emptyDirectory,
  hashPassword,
  normalizeUsername,
  parseDirectory,
} from './admin-accounts';
import { blobConfigured, postgresConfigured } from './analytics-durable';
import { getSecret } from './secrets';
import { storagePrefix } from './site';

export type AdminStore = 'blob' | 'postgres' | 'file' | 'instance';

const MAX_DOCUMENT = 48_000;

export function tenantKey(raw = storagePrefix()): string {
  const cleaned = raw.replace(/[^a-z0-9-]/gi, '').slice(0, 40);
  return cleaned || 'bakery';
}

export function adminStore(): AdminStore {
  if (blobConfigured()) return 'blob';
  if (postgresConfigured()) return 'postgres';
  if (process.env.VERCEL) return 'instance';
  return 'file';
}

export function adminStoreNote(store: AdminStore): string {
  if (store === 'blob') return 'Admin accounts are saved with the bakery.';
  if (store === 'postgres') return 'Admin accounts are saved in the bakery database.';
  if (store === 'instance') return 'Admin accounts on this copy last until the copy restarts.';
  return 'Admin accounts are saved on this computer.';
}

function filePath(tenant: string, store: AdminStore): string {
  if (store === 'instance') return path.join('/tmp', `bakery-admins-${tenant}.json`);
  return path.join(process.cwd(), '.data', 'admins', `${tenant}.json`);
}

function readFileDirectory(tenant: string, store: AdminStore): AdminDirectory | null {
  try {
    return parseDirectory(fs.readFileSync(filePath(tenant, store), 'utf8'));
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
    if (code === 'ENOENT') return emptyDirectory();
    return null;
  }
}

function writeFileDirectory(tenant: string, store: AdminStore, directory: AdminDirectory): boolean {
  const text = JSON.stringify(directory);
  if (text.length > MAX_DOCUMENT) return false;
  const target = filePath(tenant, store);
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    fs.writeFileSync(target, text, { mode: 0o600 });
    return true;
  } catch {
    return false;
  }
}

async function readBlobDirectory(tenant: string): Promise<AdminDirectory | null> {
  const token = getSecret('BLOB_READ_WRITE_TOKEN');
  if (!token) return null;
  try {
    const result = await get(`admins/${tenant}.json`, { access: 'private', token, useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) return emptyDirectory();
    return parseDirectory(await new Response(result.stream).text());
  } catch (error) {
    if (error instanceof BlobNotFoundError) return emptyDirectory();
    return null;
  }
}

async function writeBlobDirectory(tenant: string, directory: AdminDirectory): Promise<boolean> {
  const token = getSecret('BLOB_READ_WRITE_TOKEN');
  const text = JSON.stringify(directory);
  if (!token || text.length > MAX_DOCUMENT) return false;
  try {
    await put(`admins/${tenant}.json`, text, {
      access: 'private',
      token,
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
    });
    return true;
  } catch {
    return false;
  }
}

async function withPg<T>(run: (client: Client) => Promise<T>): Promise<T | null> {
  if (!postgresConfigured()) return null;
  const client = new Client({ connectionString: process.env.POSTGRES_URL, connectionTimeoutMillis: 4000 });
  try {
    await client.connect();
    await client.query(
      `CREATE TABLE IF NOT EXISTS bakery_admin_directory (
         tenant text PRIMARY KEY,
         document text NOT NULL
       )`,
    );
    return await run(client);
  } catch {
    return null;
  } finally {
    await client.end().catch(() => undefined);
  }
}

async function readPostgresDirectory(tenant: string): Promise<AdminDirectory | null> {
  return withPg(async (client) => {
    const result = await client.query<{ document: string }>(
      `SELECT document FROM bakery_admin_directory WHERE tenant = $1`,
      [tenant],
    );
    if (!result.rows.length) return emptyDirectory();
    return parseDirectory(result.rows[0].document);
  });
}

async function writePostgresDirectory(tenant: string, directory: AdminDirectory): Promise<boolean> {
  const text = JSON.stringify(directory);
  if (text.length > MAX_DOCUMENT) return false;
  const wrote = await withPg(async (client) => {
    await client.query(
      `INSERT INTO bakery_admin_directory (tenant, document) VALUES ($1, $2)
       ON CONFLICT (tenant) DO UPDATE SET document = EXCLUDED.document`,
      [tenant, text],
    );
    return true;
  });
  return wrote === true;
}

export async function loadDirectory(tenant = tenantKey()): Promise<{ store: AdminStore; directory: AdminDirectory } | null> {
  const store = adminStore();
  if (store === 'blob') {
    const directory = await readBlobDirectory(tenant);
    return directory ? { store, directory } : null;
  }
  if (store === 'postgres') {
    const directory = await readPostgresDirectory(tenant);
    return directory ? { store, directory } : null;
  }
  const directory = readFileDirectory(tenant, store);
  return directory ? { store, directory } : null;
}

export async function saveDirectory(tenant: string, directory: AdminDirectory, store = adminStore()): Promise<boolean> {
  if (store === 'blob') return writeBlobDirectory(tenant, directory);
  if (store === 'postgres') return writePostgresDirectory(tenant, directory);
  return writeFileDirectory(tenant, store, directory);
}

export function bootstrapUsername(): string {
  const named = getSecret('ADMIN_USERNAME');
  const normal = named ? normalizeUsername(named) : null;
  return normal || 'admin';
}

export async function ensureLocalAdmin(tenant = tenantKey()): Promise<boolean> {
  if (process.env.VERCEL) return false;
  const password = getSecret('ADMIN_PASSWORD');
  if (!password) return false;
  const loaded = await loadDirectory(tenant);
  if (!loaded) return false;
  const username = bootstrapUsername();
  if (loaded.directory.accounts.some((account) => account.username === username)) return true;
  const passwordHash = await hashPassword(password);
  if (!passwordHash) return false;
  const account: AdminAccount = {
    id: randomBytes(9).toString('base64url'),
    username,
    passwordHash,
    passkeys: [],
    createdAt: new Date().toISOString(),
  };
  const next = addAccount(loaded.directory, account);
  if (!next) return false;
  return saveDirectory(tenant, next, loaded.store);
}
