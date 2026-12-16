import fs from 'node:fs';
import path from 'node:path';
import { bootstrapUsername, ensureLocalAdmin, tenantKey } from '../lib/admin-directory';

function tenantFromOverlay(): string {
  const dir = process.env.SITE_CONFIG_DIR?.trim();
  if (!dir) return tenantKey();
  const root = path.resolve(process.cwd());
  const file = path.resolve(root, dir, 'site.json');
  if (file !== root && !file.startsWith(`${root}${path.sep}`)) return tenantKey();
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as { storagePrefix?: unknown };
    if (typeof parsed.storagePrefix === 'string') return tenantKey(parsed.storagePrefix);
  } catch {
    return tenantKey();
  }
  return tenantKey();
}

async function main() {
  if (process.env.VERCEL) {
    console.error('This setup runs only on a local computer.');
    process.exit(1);
  }
  const saved = await ensureLocalAdmin(tenantFromOverlay());
  if (!saved) {
    console.error('The local admin account was not saved. Create the local bakery password first.');
    process.exit(1);
  }
  console.log(`Local admin username: ${bootstrapUsername()}`);
  console.log('Saved on this computer. The password was not printed.');
}

main().catch(() => {
  console.error('The local admin account was not saved.');
  process.exit(1);
});
