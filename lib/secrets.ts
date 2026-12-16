import fs from 'node:fs';
import path from 'node:path';
import { ALLOWED_SECRET_KEYS } from './connector-catalog';

const ENV_LOCAL_PATH = path.join(process.cwd(), '.env.local');

function envFilePath(): string {
  const override = process.env.SECRETS_FILE?.trim();
  if (!override) return ENV_LOCAL_PATH;
  const root = path.resolve(process.cwd());
  const resolved = path.resolve(root, override);
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) return ENV_LOCAL_PATH;
  return resolved;
}

const PLACEHOLDER_RE =
  /^(your[-_].+|changeme.*)$|X{6,}|example\.com|yourdomain\.com|your-generated-secret-here|your-strong-|your-production-token-here|your-location-id/i;

export function isUsableSecret(value: string | undefined | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (PLACEHOLDER_RE.test(trimmed)) return false;
  return true;
}

function canReadLocalEnvFile(): boolean {
  return !process.env.VERCEL;
}

export function canWriteLocalSecrets(): boolean {
  return !process.env.VERCEL && process.env.NODE_ENV !== 'production';
}

export function parseEnvFile(contents: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
      try {
        value = JSON.parse(value);
      } catch {
        value = value.slice(1, -1);
      }
    } else if (value.startsWith("'") && value.endsWith("'") && value.length >= 2) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

let envFileCache: { mtimeMs: number; values: Record<string, string> } | null = null;

function readLocalEnvFile(): Record<string, string> {
  if (!canReadLocalEnvFile()) return {};
  try {
    const mtimeMs = fs.statSync(envFilePath()).mtimeMs;
    if (envFileCache && envFileCache.mtimeMs === mtimeMs) return envFileCache.values;
    const values = parseEnvFile(fs.readFileSync(envFilePath(), 'utf8'));
    envFileCache = { mtimeMs, values };
    return values;
  } catch {
    envFileCache = null;
    return {};
  }
}

function canReadNamedSecret(name: string): boolean {
  if (ALLOWED_SECRET_KEYS.has(name) || name === 'AUTH_URL') return true;
  return /^OWNER_PASSWORD_[A-Z0-9]{1,24}$/.test(name);
}

export function getSecret(name: string): string | undefined {
  if (canReadLocalEnvFile() && canReadNamedSecret(name)) {
    const overlay = readLocalEnvFile();
    if (isUsableSecret(overlay[name])) return overlay[name].trim();
  }
  const fromEnv = process.env[name];
  if (isUsableSecret(fromEnv)) return fromEnv!.trim();
  return undefined;
}

function encodeEnvValue(value: string): string {
  if (/[\s#'"\\]/.test(value)) {
    return JSON.stringify(value);
  }
  return value;
}

export function upsertLocalSecrets(updates: Record<string, string>): string[] {
  if (!canWriteLocalSecrets()) {
    throw new Error('Local secret files cannot be written on Vercel. Set variables in the Vercel project settings.');
  }

  const written: string[] = [];
  let text = '';
  try {
    text = fs.readFileSync(envFilePath(), 'utf8');
  } catch {
    text =
      '# Local secrets for this bakery. Never commit this file.\n' +
      '# Written by /admin connectors or `npm run setup:secrets`.\n\n';
  }

  for (const [key, rawValue] of Object.entries(updates)) {
    if (!ALLOWED_SECRET_KEYS.has(key)) continue;
    if (key.startsWith('NEXT_PUBLIC_')) continue;
    const value = rawValue.trim();
    if (!value) continue;
    const line = `${key}=${encodeEnvValue(value)}`;
    const re = new RegExp(`^${key}=.*$`, 'm');
    if (re.test(text)) {
      text = text.replace(re, line);
    } else {
      if (!text.endsWith('\n')) text += '\n';
      text += `${line}\n`;
    }
    written.push(key);
  }

  writeEnvFile(text);
  return written;
}

export function removeLocalSecrets(keys: string[]): string[] {
  if (!canWriteLocalSecrets()) {
    throw new Error('Local secret files cannot be written on Vercel. Set variables in the Vercel project settings.');
  }

  let text = '';
  try {
    text = fs.readFileSync(envFilePath(), 'utf8');
  } catch {
    return [];
  }

  const removed: string[] = [];
  for (const key of keys) {
    if (!ALLOWED_SECRET_KEYS.has(key)) continue;
    if (key.startsWith('NEXT_PUBLIC_')) continue;
    const re = new RegExp(`^${key}=.*(?:\\r?\\n|$)`, 'm');
    if (!re.test(text)) continue;
    text = text.replace(re, '');
    removed.push(key);
  }

  if (removed.length > 0) writeEnvFile(text);
  return removed;
}

function writeEnvFile(text: string) {
  const file = envFilePath();
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, text, { encoding: 'utf8', mode: 0o600 });
  envFileCache = null;
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    // chmod can fail on some FS; the write still succeeded
  }
}

function isLocalHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

/** Prefer the host the customer actually opened. A localhost AUTH_URL must not pin public links. */
export function resolvePublicOrigin(request: Request, configured: string | undefined): string {
  const hostHeader = request.headers.get('x-forwarded-host') || request.headers.get('host') || '';
  const host = hostHeader.split(',')[0]?.trim() || '';
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const proto = forwardedProto || (host && !isLocalHost(host.split(':')[0] || '') ? 'https' : 'http');
  const fromRequest = host ? `${proto}://${host}` : '';
  if (!configured) return fromRequest || 'http://localhost:3000';

  let configuredUrl: URL;
  try {
    configuredUrl = new URL(configured);
  } catch {
    return fromRequest || 'http://localhost:3000';
  }
  if (!fromRequest) return configuredUrl.origin;

  let requestUrl: URL;
  try {
    requestUrl = new URL(fromRequest);
  } catch {
    return configuredUrl.origin;
  }
  if (isLocalHost(configuredUrl.hostname) && !isLocalHost(requestUrl.hostname)) {
    return requestUrl.origin;
  }
  const published = Boolean(process.env.VERCEL) || process.env.NODE_ENV === 'production';
  if (published && configuredUrl.host !== requestUrl.host) return requestUrl.origin;
  return configuredUrl.origin;
}

export function publicOrigin(request: Request): string {
  const configured = getSecret('AUTH_URL') || process.env.AUTH_URL;
  const usable = isUsableSecret(configured) ? configured!.trim() : undefined;
  return resolvePublicOrigin(request, usable);
}
