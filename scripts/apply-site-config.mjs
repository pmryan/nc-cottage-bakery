#!/usr/bin/env node
/**
 * Optional per-bakery overlay. Runs before `next dev` / `next build`.
 *
 * SITE_CONFIG_DIR  — local folder with overlay/ and optional site.json
 * SITE_CONFIG_REPO — git URL to clone into .site-config/
 * SITE_CONFIG_REF  — optional branch or tag
 * SITE_CONFIG_TOKEN — optional GitHub token for https://github.com clones
 *
 * Never prints secret or env values.
 */
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';

const root = process.cwd();
const cloneDest = join(root, '.site-config');

const BLOCKED_PROD_KEYS = new Set([
  'AUTH_SECRET',
  'ADMIN_PASSWORD',
  'EMAIL_SERVER_PASSWORD',
]);

function isBlockedSecretKey(key) {
  if (BLOCKED_PROD_KEYS.has(key)) return true;
  if (key.startsWith('NEXT_PUBLIC_')) return false;
  if (/^SQUARE_/.test(key)) return true;
  if (/_SECRET$|_PASSWORD$|_TOKEN$/.test(key)) return true;
  if (/^(GOOGLE|APPLE|FACEBOOK|GITHUB|TWITTER)_CLIENT_/.test(key)) return true;
  return false;
}

function allowedProductionKey(key) {
  if (isBlockedSecretKey(key)) return false;
  if (key.startsWith('NEXT_PUBLIC_')) return true;
  return (
    key === 'AUTH_URL' ||
    key === 'EMAIL_FROM' ||
    key === 'EMAIL_SERVER_USER' ||
    key === 'EMAIL_SERVER_HOST' ||
    key === 'EMAIL_SERVER_PORT'
  );
}

function envLine(key, value) {
  const s = value == null ? '' : String(value);
  if (s === '') return `${key}=`;
  if (/^[A-Za-z0-9_./:@+-]+$/.test(s)) return `${key}=${s}`;
  return `${key}=${JSON.stringify(s)}`;
}

function cloneUrl(repo) {
  const token = process.env.SITE_CONFIG_TOKEN;
  if (!token) return repo;
  try {
    const url = new URL(repo);
    if (url.protocol === 'https:' && /^(www\.)?github\.com$/i.test(url.hostname)) {
      url.username = 'x-access-token';
      url.password = token;
      return url.toString();
    }
  } catch {
    // not an https URL; clone as-is
  }
  return repo;
}

function resolveConfigDir() {
  const dirEnv = process.env.SITE_CONFIG_DIR?.trim();
  if (dirEnv) {
    const dir = resolve(root, dirEnv);
    if (existsSync(dir)) return dir;
  }

  const repo = process.env.SITE_CONFIG_REPO?.trim();
  if (!repo) return null;

  rmSync(cloneDest, { recursive: true, force: true });

  const args = ['clone', '--depth', '1'];
  const ref = process.env.SITE_CONFIG_REF?.trim();
  if (ref) args.push('--branch', ref);
  args.push(cloneUrl(repo), cloneDest);

  const result = spawnSync('git', args, {
    stdio: 'inherit',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (result.status !== 0) {
    console.error('Failed to clone SITE_CONFIG_REPO');
    process.exit(result.status || 1);
  }
  return cloneDest;
}

function writePublicEnv(site) {
  const publicEnv = site?.publicEnv;
  if (!publicEnv || typeof publicEnv !== 'object' || Array.isArray(publicEnv)) {
    return;
  }

  const allLines = [];
  const prodLines = [];
  for (const [key, value] of Object.entries(publicEnv)) {
    if (!key) continue;
    allLines.push(envLine(key, value));
    if (allowedProductionKey(key)) prodLines.push(envLine(key, value));
  }

  writeFileSync(join(root, '.env.site.local'), `${allLines.join('\n')}\n`);

  const production =
    Boolean(process.env.VERCEL) || process.env.NODE_ENV === 'production';
  if (production && prodLines.length > 0) {
    writeFileSync(join(root, '.env.production.local'), `${prodLines.join('\n')}\n`);
  }
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function writeBrandFavicon() {
  let emoji = '🧁';
  try {
    const site = JSON.parse(readFileSync(join(root, 'site.json'), 'utf8'));
    if (site.brandEmoji) emoji = String(site.brandEmoji);
  } catch {
    // template default
  }
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <text x="16" y="23" text-anchor="middle" font-size="22">${escapeXml(emoji)}</text>
</svg>
`;
  mkdirSync(join(root, 'app'), { recursive: true });
  writeFileSync(join(root, 'app/icon.svg'), svg);
  const legacyIco = join(root, 'app/favicon.ico');
  if (existsSync(legacyIco)) rmSync(legacyIco);
}

const configDir = resolveConfigDir();
if (!configDir) {
  writeBrandFavicon();
  console.log('No site config overlay; using template defaults.');
  process.exit(0);
}

const overlay = join(configDir, 'overlay');
if (existsSync(overlay)) {
  cpSync(overlay, root, { recursive: true, force: true });
}

const overlaySiteJson = join(configDir, 'site.json');
if (existsSync(overlaySiteJson)) {
  copyFileSync(overlaySiteJson, join(root, 'site.json'));
}

const menuFile = join(configDir, 'menu-config.ts');
if (existsSync(menuFile)) {
  mkdirSync(join(root, 'lib'), { recursive: true });
  copyFileSync(menuFile, join(root, 'lib/menu-config.ts'));
}

const sitePath = join(root, 'site.json');
if (existsSync(sitePath)) {
  try {
    const site = JSON.parse(readFileSync(sitePath, 'utf8'));
    writePublicEnv(site);
  } catch {
    // invalid site.json — overlay files still applied
  }
}

writeBrandFavicon();
console.log('Applied site config overlay.');
