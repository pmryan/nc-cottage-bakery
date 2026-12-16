import { execFileSync } from 'node:child_process';

export default function globalTeardown() {
  execFileSync('git', ['checkout', '--', 'site.json', 'lib/menu-config.ts'], { stdio: 'ignore' });
}
