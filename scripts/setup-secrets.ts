/**
 * Creates or updates gitignored .env.local with AUTH_SECRET and ADMIN_PASSWORD.
 * OAuth / Square / Gmail SMTP tokens are added in /admin → Connectors (dev)
 * or Vercel Environment Variables (production).
 *
 *   npm run setup:secrets
 */
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { parseEnvFile } from '../lib/secrets';

const envPath = path.join(process.cwd(), '.env.local');

function upsert(text: string, key: string, value: string): string {
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, 'm');
  if (re.test(text)) return text.replace(re, line);
  return `${text.replace(/\s*$/, '')}\n${line}\n`;
}

async function main() {
  const rl = readline.createInterface({ input, output });
  let text = '';
  if (fs.existsSync(envPath)) {
    text = fs.readFileSync(envPath, 'utf8');
    console.log('Updating existing .env.local');
  } else {
    const example = path.join(process.cwd(), '.env.example');
    text = fs.existsSync(example)
      ? fs.readFileSync(example, 'utf8')
      : '# Local secrets. Never commit this file.\n';
    console.log('Created .env.local from .env.example');
  }

  const existing = parseEnvFile(text);
  if (!existing.AUTH_SECRET || /your-|XXXX/.test(existing.AUTH_SECRET)) {
    text = upsert(text, 'AUTH_SECRET', randomBytes(32).toString('base64'));
    console.log('Generated AUTH_SECRET');
  } else {
    console.log('AUTH_SECRET already set');
  }

  if (!existing.ADMIN_PASSWORD || existing.ADMIN_PASSWORD.length < 8) {
    const entered = (await rl.question('Admin password for /admin (leave blank to generate): ')).trim();
    const password = entered || randomBytes(18).toString('base64url');
    text = upsert(text, 'ADMIN_PASSWORD', password);
    if (!entered) console.log(`Generated ADMIN_PASSWORD: ${password}`);
    else console.log('Saved ADMIN_PASSWORD');
  } else {
    console.log('ADMIN_PASSWORD already set');
  }

  if (!existing.AUTH_URL) {
    text = upsert(text, 'AUTH_URL', 'http://localhost:3000');
  }

  fs.writeFileSync(envPath, text, { encoding: 'utf8', mode: 0o600 });
  try {
    fs.chmodSync(envPath, 0o600);
  } catch {
    // ignore
  }

  console.log('\nWrote .env.local (mode 600, gitignored).');
  console.log('Next:');
  console.log('  1. npm run dev');
  console.log('  2. Open /admin and paste Google / Square / other tokens in Connectors');
  console.log('  3. On Vercel, add the same keys under Settings → Environment Variables');
  rl.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
