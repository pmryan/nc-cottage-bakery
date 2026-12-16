import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

function adminPassword(): string {
  const override = path.join(process.cwd(), '.data', 'e2e-secrets.env');
  const file = fs.existsSync(override) ? override : path.join(process.cwd(), '.env.local');
  const text = fs.readFileSync(file, 'utf8');
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || !line.startsWith('ADMIN_PASSWORD=')) continue;
    let value = line.slice('ADMIN_PASSWORD='.length).trim();
    if (value.startsWith('"') && value.endsWith('"')) {
      try {
        value = JSON.parse(value);
      } catch {
        value = value.slice(1, -1);
      }
    }
    if (value) return value;
  }
  throw new Error('ADMIN_PASSWORD is not set in .env.local. Run npm run setup:secrets.');
}

async function loginAsAdmin(page: Page) {
  await page.goto('/admin');
  const password = page.getByPlaceholder('Enter password');
  await expect(password).toBeVisible();
  await password.fill(adminPassword());
  const login = page.waitForResponse(
    (response) =>
      response.url().includes('/api/admin/login') && response.request().method() === 'POST'
  );
  await page.getByRole('button', { name: 'Enter Editor' }).click();
  const response = await login;
  expect(response.ok(), `admin login failed: ${response.status()}`).toBeTruthy();
  await expect(page.getByRole('heading', { name: 'Connectors & tokens' })).toBeVisible({
    timeout: 15_000,
  });
}

function googleCard(page: Page) {
  return page.locator('article').filter({ hasText: 'Sign in with Google' });
}

test.describe('Connectors UI', () => {
  test('login stays empty until Google tokens are saved, then hides again after remove', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('body')).toContainText(/Bakery|Order/i);

    await page.goto('/login');
    await expect(page.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue with Google' })).toHaveCount(0);

    await loginAsAdmin(page);
    await expect(page.getByText('.env.local (gitignored)')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Customer logins' })).toBeVisible();

    const google = googleCard(page);
    await expect(google.getByText('Missing')).toBeVisible();
    await expect(google.getByText('http://localhost:3000/api/auth/callback/google')).toBeVisible();

    await google.getByLabel('Client ID').fill('test-id.apps.googleusercontent.com');
    await google.getByLabel('Client secret').fill('test-secret-value-not-real');
    await google.getByRole('button', { name: 'Save to .env.local' }).click();
    await expect(google.getByText('Configured')).toBeVisible({ timeout: 10_000 });
    await expect(google.getByRole('button', { name: 'Remove saved values' })).toBeVisible();

    await page.goto('/login');
    await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible();

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Connectors & tokens' })).toBeVisible();
    await googleCard(page).getByRole('button', { name: 'Remove saved values' }).click();
    await expect(googleCard(page).getByText('Missing')).toBeVisible({ timeout: 10_000 });

    await page.goto('/login');
    await expect(page.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue with Google' })).toHaveCount(0);
  });

  test('connectors layout still works at a phone width', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAsAdmin(page);
    const google = googleCard(page);
    await expect(google).toBeVisible();
    await expect(google.getByRole('button', { name: 'Save to .env.local' })).toBeVisible();
  });
});
