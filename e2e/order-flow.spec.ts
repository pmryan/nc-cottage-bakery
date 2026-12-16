import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const shots = '/opt/cursor/artifacts';

async function shot(page: Page, name: string) {
  fs.mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, `${name}.png`), fullPage: false });
}

test('customer can configure, change quantity, and send a practice order', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sprinkled Forest Bakery' })).toBeVisible();
  await shot(page, 'home-desktop');
  await expect(page.getByText('DEBUG:')).toHaveCount(0);
  await expect(page.locator('#debug-panel')).toHaveCount(0);
  await expect(page.getByText('Your Bakery Name')).toHaveCount(0);
  await expect(page.getByText('hello@yourdomain.com')).toHaveCount(0);

  await page.getByRole('button', { name: 'Customize' }).first().click();
  const dialog = page.locator('.modal');
  await expect(dialog.getByText('Price', { exact: true })).toBeVisible();
  await shot(page, 'configurator-desktop');
  await dialog.getByRole('button', { name: /Add to Cart/ }).click();

  await expect(page.getByRole('button', { name: /Cart \(1\)/ }).first()).toBeVisible();
  await page.getByRole('button', { name: /Cart \(1\)/ }).first().click();
  await page.getByRole('button', { name: /Increase Dozen Chocolate Covered Oreos/ }).click();
  await shot(page, 'cart-desktop');
  await page.getByRole('button', { name: 'Checkout' }).click();

  await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible();
  await expect(page.getByText(/added to cart/)).toBeVisible();
  await expect(page.getByText('Needed by (optional)')).toBeVisible();
  await page.getByLabel('Full name').fill('Test Reviewer');
  await page.getByLabel('Phone').fill('9195550100');
  await page.getByLabel('Email').fill('reviewer@example.test');
  await page.getByText('Delivery', { exact: true }).click();
  await page.getByLabel('Delivery address').fill('123 Main St, Raleigh, NC 27603');

  const button = page.getByRole('button', { name: /Send request — \$/ });
  const label = await button.innerText();
  const match = label.match(/\$(\d+\.\d{2})/);
  expect(match).toBeTruthy();
  await expect(page.getByText('Estimated total')).toBeVisible();
  const total = page.locator('form').getByText(match![0]).last();
  await expect(total).toBeVisible();
  await shot(page, 'checkout-desktop');
  await expect(page.getByText('clipboard')).toHaveCount(0);
  await expect(page.getByText('within a few hours')).toHaveCount(0);

  await button.click();
  await expect(page.getByRole('heading', { name: 'Request sent' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/DEV-/)).toBeVisible();
  await expect(page.getByText('No card was charged')).toBeVisible();
  await shot(page, 'confirmation-desktop');
});

test('mobile shop, cart, and checkout stay usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('#debug-panel')).toHaveCount(0);
  await shot(page, 'home-mobile');
  await page.getByRole('article').filter({ hasText: 'Wedding Cakes' }).getByRole('button', { name: 'Customize' }).click();
  const dialog = page.locator('.modal');
  await expect(dialog.getByText('Priced for this cake.')).toBeVisible();
  await shot(page, 'configurator-mobile');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('article').filter({ hasText: 'Dozen Chocolate Covered Oreos' }).getByRole('button', { name: 'Customize' }).click();
  await dialog.getByRole('button', { name: /Add to Cart/ }).click();
  await page.getByRole('button', { name: /Cart \(1\)/ }).first().click();
  await expect(page.getByRole('button', { name: 'Checkout' })).toBeVisible();
  await shot(page, 'cart-mobile');
  await page.getByRole('button', { name: 'Checkout' }).click();
  await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible();
  await expect(page.getByText(/added to cart/)).toBeVisible();
  await expect(page.getByRole('banner').getByText('Sprinkled Forest Bakery')).toBeVisible();
  await shot(page, 'checkout-mobile');
});

test('unknown paths 404 and /menu is the shop', async ({ page }) => {
  const missing = await page.goto('/no-such-bakery-page');
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();

  const menu = await page.goto('/menu');
  expect(menu?.status()).toBeLessThan(400);
  await expect(page.getByRole('heading', { name: 'Sprinkled Forest Bakery' })).toBeVisible();
});

test('owner report stays private and does not show sample numbers as real', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/login');
  await shot(page, 'login-desktop');
  await page.goto('/analytics');
  await expect(page.getByRole('heading', { name: 'How the shop is doing' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in as Patrick' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sign in as Ginny' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Admin sign-in' })).toBeVisible();
  await expect(page.getByText('$64.00')).toHaveCount(0);
  await shot(page, 'analytics-locked-desktop');
  const file = path.join(process.cwd(), '.data', 'e2e-secrets.env');
  const text = fs.readFileSync(file, 'utf8');
  const password = text.split('\n').find((line) => line.startsWith('ADMIN_PASSWORD='))?.slice('ADMIN_PASSWORD='.length).trim();
  expect(password).toBeTruthy();
  await page.getByRole('link', { name: 'Admin sign-in' }).click();
  await expect(page.getByRole('heading', { name: 'Admin sign-in' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Use a passkey' })).toBeVisible();
  await page.getByLabel('Username').fill('admin');
  await page.getByLabel('Password').fill(password!);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Practice orders', { exact: true })).toBeVisible();
  await expect(page.getByText('Unavailable')).toHaveCount(0);
  await expect(page.getByText('Sample numbers. Not this bakery.')).toHaveCount(0);
  await shot(page, 'analytics-desktop');
  await page.getByRole('button', { name: 'Show a sample layout' }).click();
  await expect(page.getByText('Sample numbers. Not this bakery.')).toBeVisible();
  await shot(page, 'analytics-sample-desktop');
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Connections' })).toBeVisible();
  await expect(page.getByText('AUTH_SECRET')).toHaveCount(0);
  await expect(page.getByText('AUTH_URL')).toHaveCount(0);
  await expect(page.getByText('ADMIN_PASSWORD')).toHaveCount(0);
  await shot(page, 'admin-desktop');
});
