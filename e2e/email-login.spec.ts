import { expect, test } from '@playwright/test';

test.describe('Email magic-link login', () => {
  test('rejects an invalid address and signs in with a local magic link', async ({ page }) => {
    const invalid = await page.request.post('/api/auth/email/request', {
      data: { email: 'not-an-email', callbackUrl: '/account' },
    });
    expect(invalid.status()).toBe(400);

    await page.goto('/login');
    await expect(page.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible();
    await page.getByLabel('Email').fill('customer@example.test');
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();

    const send = await page.request.post('/api/auth/email/request', {
      data: { email: 'customer@example.test', callbackUrl: '/account' },
    });
    expect(send.ok()).toBeTruthy();
    const body = (await send.json()) as { ok?: boolean; devLink?: string };
    expect(body.devLink, 'local dev should return a sign-in link when Gmail SMTP is unset').toBeTruthy();

    await page.goto(body.devLink!);
    await expect(page.getByRole('heading', { name: 'Finish signing in' })).toBeVisible();
    await page.getByRole('button', { name: 'Continue to your account' }).click();
    await expect(page.getByRole('heading', { name: 'Your Orders' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Welcome back, customer/)).toBeVisible();
  });

  test('a used magic link cannot be reused', async ({ request, page }) => {
    const send = await request.post('/api/auth/email/request', {
      data: { email: 'once@example.test', callbackUrl: '/account' },
    });
    expect(send.ok()).toBeTruthy();
    const { devLink } = (await send.json()) as { devLink?: string };
    expect(devLink).toBeTruthy();

    await page.goto(devLink!);
    await page.getByRole('button', { name: 'Continue to your account' }).click();
    await expect(page.getByRole('heading', { name: 'Your Orders' })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();

    await page.goto(devLink!);
    await page.getByRole('button', { name: 'Continue to your account' }).click();
    await page.waitForURL(/\/login(?:\?|$)/, { timeout: 10_000 });
    await expect(page.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your Orders' })).toHaveCount(0);
  });
});
