import fs from 'node:fs';
import path from 'node:path';
import { ALLOWED_SECRET_KEYS } from './connector-catalog';

const ENV_LOCAL_PATH = path.join(process.cwd(), '.env.local');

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
    const mtimeMs = fs.statSync(ENV_LOCAL_PATH).mtimeMs;
    if (envFileCache && envFileCache.mtimeMs === mtimeMs) return envFileCache.values;
    const values = parseEnvFile(fs.readFileSync(ENV_LOCAL_PATH, 'utf8'));
    envFileCache = { mtimeMs, values };
    return values;
  } catch {
    envFileCache = null;
    return {};
  }
}

export function getSecret(name: string): string | undefined {
  if (canReadLocalEnvFile() && ALLOWED_SECRET_KEYS.has(name)) {
    try {
      fs.accessSync(ENV_LOCAL_PATH);
      const overlay = readLocalEnvFile();
      return isUsableSecret(overlay[name]) ? overlay[name].trim() : undefined;
    } catch {
      // no local file; fall through to process.env (Vercel / shell)
    }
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
    text = fs.readFileSync(ENV_LOCAL_PATH, 'utf8');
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
    text = fs.readFileSync(ENV_LOCAL_PATH, 'utf8');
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
  fs.writeFileSync(ENV_LOCAL_PATH, text, { encoding: 'utf8', mode: 0o600 });
  envFileCache = null;
  try {
    fs.chmodSync(ENV_LOCAL_PATH, 0o600);
  } catch {
    // chmod can fail on some FS; the write still succeeded
  }
}

export function publicOrigin(request: Request): string {
  const configured = getSecret('AUTH_URL') || process.env.AUTH_URL;
  if (isUsableSecret(configured)) return configured!.replace(/\/$/, '');
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  const proto =
    request.headers.get('x-forwarded-proto') || (process.env.VERCEL ? 'https' : 'http');
  if (host) return `${proto}://${host}`;
  return 'http://localhost:3000';
}
