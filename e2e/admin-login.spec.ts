import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

function adminPassword(): string {
  const file = path.join(process.cwd(), '.data', 'e2e-secrets.env');
  const text = fs.readFileSync(file, 'utf8');
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line.startsWith('ADMIN_PASSWORD=')) continue;
    let value = line.slice('ADMIN_PASSWORD='.length).trim();
    if (value.startsWith('"') && value.endsWith('"')) value = JSON.parse(value);
    if (value) return value;
  }
  throw new Error('Local admin password is missing.');
}

async function virtualPasskey(page: Page) {
  const client = await page.context().newCDPSession(page);
  await client.send('WebAuthn.enable');
  await client.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

test('admin login is one username form and the old owner forms are gone', async ({ page }) => {
  await page.goto('/admin/login');
  await expect(page.getByRole('heading', { name: 'Admin sign-in' })).toBeVisible();
  await expect(page.getByLabel('Username')).toBeVisible();
  await expect(page.getByLabel('Password')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Use a passkey' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in as Patrick' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sign in as Ginny' })).toHaveCount(0);
  await expect(page.getByText('OWNER_PASSWORD')).toHaveCount(0);

  await page.goto('/analytics');
  await expect(page.getByRole('button', { name: 'Sign in as Patrick' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sign in as Ginny' })).toHaveCount(0);
});

test('a passkey registered by an admin can open admin again', async ({ page }) => {
  await virtualPasskey(page);
  await page.goto('/admin/login?next=/admin');
  await page.getByLabel('Username').fill('admin');
  await page.getByLabel('Password').fill(adminPassword());
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Admins' })).toBeVisible();

  const passkeyUser = 'pkuser';
  const passkeyPassword = 'passkey-test-only';
  await page.getByLabel('New username').fill(passkeyUser);
  await page.getByLabel('New password').fill(passkeyPassword);
  await page.getByRole('button', { name: 'Add admin' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: passkeyUser })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Admin sign-in' })).toBeVisible();
  await page.getByLabel('Username').fill(passkeyUser);
  await page.getByLabel('Password').fill(passkeyPassword);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText(`Signed in as ${passkeyUser}.`)).toBeVisible();

  const before = await page.getByText(/on this sign-in\./).innerText();
  const beforeCount = Number(before.match(/(\d+)/)?.[1] || 0);
  const nextCount = beforeCount + 1;
  const nextLabel = nextCount === 1 ? '1 passkey on this sign-in.' : `${nextCount} passkeys on this sign-in.`;
  await page.getByRole('button', { name: 'Add a passkey' }).click();
  await expect(page.getByText(nextLabel, { exact: true })).toBeVisible({ timeout: 20_000 });

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Admin sign-in' })).toBeVisible();
  await page.getByRole('button', { name: 'Use a passkey' }).click();
  await expect(page.getByRole('heading', { name: 'Admins' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(`Signed in as ${passkeyUser}.`)).toBeVisible();
});
