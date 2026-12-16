import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const out = '/opt/cursor/artifacts';
const base = 'http://localhost:3000';

function password() {
  const file = path.join(process.cwd(), '.env.local');
  const text = fs.readFileSync(file, 'utf8');
  for (const raw of text.split(/\n/)) {
    if (!raw.startsWith('ADMIN_PASSWORD=')) continue;
    let value = raw.slice('ADMIN_PASSWORD='.length).trim();
    if (value.startsWith('"') && value.endsWith('"')) value = JSON.parse(value);
    return value;
  }
  throw new Error('ADMIN_PASSWORD missing');
}

async function shot(page, name) {
  fs.mkdirSync(out, { recursive: true });
  await page.screenshot({ path: path.join(out, name), fullPage: false });
}

async function addOreos(page) {
  await page.getByRole('button', { name: 'Customize' }).first().click();
  const dialog = page.locator('.modal');
  await dialog.getByRole('button', { name: /Add to Cart/ }).click();
  await page.getByRole('button', { name: /Cart \(/ }).first().click();
  await page.getByRole('button', { name: /Increase Dozen Chocolate Covered Oreos/ }).click();
}

const browser = await chromium.launch();
const page = await browser.newPage();

await page.setViewportSize({ width: 1280, height: 900 });
await page.goto(base);
await page.getByRole('heading', { name: 'Sprinkled Forest Bakery' }).waitFor();
if (await page.getByText('Your NC Cottage Bakery').count()) throw new Error('template name still showing');
if (await page.getByText('Dozen Chocolate-Dipped Cookies').count()) throw new Error('template menu still showing');
await shot(page, 'home-desktop.png');
await page.locator('#menu').scrollIntoViewIfNeeded();
await shot(page, 'menu-desktop.png');

await page.getByRole('heading', { name: 'Wedding Cakes' }).scrollIntoViewIfNeeded();
await page.getByRole('article').filter({ hasText: 'Wedding Cakes' }).getByRole('button', { name: 'Customize' }).click();
await page.locator('.modal').getByRole('heading', { name: 'Wedding Cakes' }).waitFor();
await shot(page, 'configurator-desktop.png');
await page.getByRole('button', { name: 'Close' }).click();

await page.getByRole('heading', { name: 'Dozen Chocolate Covered Oreos' }).scrollIntoViewIfNeeded();
await addOreos(page);
await shot(page, 'cart-desktop.png');
await page.getByRole('button', { name: 'Checkout' }).click();
await page.getByLabel('Full name').fill('Test Reviewer');
await page.getByLabel('Phone').fill('9195550100');
await page.getByLabel('Email').fill('reviewer@example.test');
await page.getByRole('radio', { name: /Delivery/ }).check({ force: true });
await page.getByLabel('Delivery address').fill('123 Main St, Raleigh, NC 27603');
await shot(page, 'checkout-desktop.png');
const label = await page.getByRole('button', { name: /Send request/ }).innerText();
const total = label.match(/\$(\d+\.\d{2})/);
if (!total) throw new Error(`missing total: ${label}`);
const shown = await page.locator('form').getByText(total[0]).count();
if (shown < 1) throw new Error('button total is not on the page');
await page.getByRole('button', { name: /Send request/ }).click();
await page.getByRole('heading', { name: 'Request sent' }).waitFor();
await shot(page, 'confirmation-desktop.png');

await page.goto(`${base}/login`);
await shot(page, 'login-desktop.png');
await page.goto(`${base}/admin/login`);
await page.getByRole('heading', { name: 'Admin sign-in' }).waitFor();
await shot(page, 'admin-login-desktop.png');
await page.getByLabel('Username').fill('admin');
await page.getByLabel('Password').fill(password());
await page.getByRole('button', { name: 'Sign in' }).click();
await page.getByRole('heading', { name: 'Admins' }).waitFor();
await page.goto(`${base}/analytics`);
await page.getByText('Practice orders', { exact: true }).waitFor();
await shot(page, 'analytics-desktop.png');
await page.goto(`${base}/admin`);
await page.getByRole('heading', { name: 'Admins' }).scrollIntoViewIfNeeded();
await shot(page, 'admin-desktop.png');

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base);
await page.getByRole('heading', { name: 'Sprinkled Forest Bakery' }).waitFor();
await shot(page, 'home-mobile.png');
await page.locator('#menu').scrollIntoViewIfNeeded();
await shot(page, 'menu-mobile.png');
await page.getByRole('article').filter({ hasText: 'Wedding Cakes' }).getByRole('button', { name: 'Customize' }).click();
await page.locator('.modal').getByRole('heading', { name: 'Wedding Cakes' }).waitFor();
await shot(page, 'configurator-mobile.png');
await page.getByRole('button', { name: 'Close' }).click();
await page.getByRole('article').filter({ hasText: 'Dozen Chocolate Covered Oreos' }).getByRole('button', { name: 'Customize' }).click();
await page.locator('.modal').getByRole('button', { name: /Add to Cart/ }).click();
await page.getByRole('button', { name: /Cart \(/ }).first().click();
await page.getByRole('button', { name: /Increase Dozen Chocolate Covered Oreos/ }).click();
await page.getByRole('button', { name: 'Checkout' }).waitFor();
await shot(page, 'cart-mobile.png');
await page.getByRole('button', { name: 'Checkout' }).click();
await page.getByText(/added to cart/).waitFor();
await shot(page, 'checkout-mobile.png');
await page.goto(`${base}/admin/login`);
await page.getByRole('heading', { name: 'Admin sign-in' }).waitFor();
await shot(page, 'admin-login-mobile.png');
await page.goto(`${base}/analytics`);
await page.getByText('Practice orders', { exact: true }).waitFor();
await shot(page, 'analytics-mobile.png');
await page.goto(`${base}/admin`);
await page.getByRole('heading', { name: 'Admins' }).waitFor();
await shot(page, 'admin-mobile.png');

await browser.close();
console.log('sprinkled forest screenshots written');
