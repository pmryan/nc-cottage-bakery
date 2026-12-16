import fs from 'node:fs';
import path from 'node:path';
import { ensureLocalAdmin } from '../lib/admin-directory';

export default async function globalSetup() {
  const src = path.join(process.cwd(), '.env.local');
  const destDir = path.join(process.cwd(), '.data');
  const dest = path.join(destDir, 'e2e-secrets.env');
  if (!fs.existsSync(src)) {
    throw new Error('Missing .env.local. Run npm run setup:secrets before e2e.');
  }
  fs.mkdirSync(destDir, { recursive: true, mode: 0o700 });
  fs.copyFileSync(src, dest);
  fs.chmodSync(dest, 0o600);
  const saved = await ensureLocalAdmin('sprinkled-forest');
  if (!saved) throw new Error('Local admin account was not saved.');
}
