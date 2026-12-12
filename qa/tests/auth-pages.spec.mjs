import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, ready } from './helpers.mjs';

const PUBLIC = 'http://localhost:5001', BUILDER = 'http://localhost:5002', COMPANY = 'http://localhost:5005';

/** Answers a cross-origin API call the way the API does, without reaching it. */
async function stub(page, path, reply) {
  await page.route(`**/api/v1${path}`, async route => {
    const request = route.request(), origin = request.headers().origin ?? BUILDER;
    const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*, content-type, authorization', 'access-control-allow-methods': '*' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const { status, body } = reply(request.postDataJSON());
    await route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) });
  });
}

for (const [name, base, email, home] of [['builder', BUILDER, 'builder1@demo.test', /\/user\/dashboard/], ['company', COMPANY, 'orbit-commerce-owner@demo.test', /\/company\/dashboard/]]) {
  test.describe(`${name} sign-in`, () => {
    test('a wrong password says so and keeps what was typed', async ({ page }) => {
      await page.goto(`${base}/login`); await ready(page);
      await page.getByTestId('login-email').fill(email);
      await page.getByTestId('login-password').fill('not-the-password-1A');
      await page.getByTestId('login-submit').click();
      await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toBeVisible();
      await expect(page.getByTestId('login-email')).toHaveValue(email);
      await expect(page).toHaveURL(`${base}/login`);
    });

    test('empty fields are stopped by the browser and nothing is sent', async ({ page }) => {
      let sent = 0;
      page.on('request', r => { if (r.url().endsWith('/auth/login') && r.method() === 'POST') sent++; });
      await page.goto(`${base}/login`); await ready(page);
      await page.getByTestId('login-submit').click();
      expect(await page.getByTestId('login-email').evaluate(el => el.validity.valueMissing)).toBe(true);
      await expect(page.getByTestId('login-email')).toBeFocused();
      expect(sent).toBe(0);
    });

    test('password can be shown and hidden', async ({ page }) => {
      await page.goto(`${base}/login`); await ready(page);
      const box = page.getByTestId('login-password');
      await box.fill('visible-for-a-moment');
      await page.getByRole('button', { name: 'Show password' }).click();
      await expect(box).toHaveAttribute('type', 'text');
      await page.getByRole('button', { name: 'Hide password' }).click();
      await expect(box).toHaveAttribute('type', 'password');
      await expect(box).toHaveValue('visible-for-a-moment');
    });

    test('two-step accounts are asked for a code, and the code is sent', async ({ page }) => {
      const bodies = [];
      await stub(page, '/auth/login', body => { bodies.push(body); return { status: 401, body: { error: { code: body.otp ? 'TWO_FACTOR_INVALID' : 'TWO_FACTOR_REQUIRED', message: 'x' } } }; });
      await page.goto(`${base}/login`); await ready(page);
      await page.getByTestId('login-email').fill(email);
      await page.getByTestId('login-password').fill('any-password-1A');
      await page.getByTestId('login-submit').click();
      await expect(page.getByTestId('login-otp')).toBeFocused();
      await page.getByTestId('login-otp').fill('123456');
      await page.getByTestId('login-submit').click();
      await expect(page.getByRole('alert').filter({ hasText: 'verification code is not correct' })).toBeVisible();
      expect(bodies.map(b => b.otp)).toEqual([undefined, '123456']);
    });

    test('the right password opens the workspace', async ({ page }) => {
      await login(page, Number(new URL(base).port), email);
      await expect(page).toHaveURL(home);
    });

    test('forgot and reset password show every state', async ({ page }) => {
      await page.goto(`${base}/login`); await ready(page);
      await page.getByRole('link', { name: 'Forgot password?' }).click();
      await expect(page.getByRole('heading', { name: 'Forgot password?' })).toBeVisible();
      await stub(page, '/auth/request-password-reset', () => ({ status: 200, body: { data: {} } }));
      await page.getByLabel('Email address').fill('nobody@demo.test');
      await page.getByRole('button', { name: 'Send reset link' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'a reset link will be sent' })).toBeVisible();

      await page.goto(`${base}/reset-password`); await ready(page);
      await expect(page.getByText('Open the reset link from your email.').first()).toBeVisible();
      await expect(page.getByRole('button', { name: 'Update password' })).toBeDisabled();

      await page.goto(`${base}/reset-password?token=sample`); await ready(page);
      await page.getByLabel('New password', { exact: true }).fill('Brand-new-pass-1');
      await page.getByLabel('Confirm password', { exact: true }).fill('Different-pass-1');
      await page.getByRole('button', { name: 'Update password' }).click();
      await expect(page.getByRole('alert').filter({ hasText: 'Passwords must match.' })).toBeVisible();
      await page.getByRole('link', { name: 'Back to sign in' }).click();
      await expect(page).toHaveURL(`${base}/login`);
    });
  });
}

test('public sign-in: each card opens its workspace, and help links work', async ({ page }) => {
  await page.goto(`${PUBLIC}/login`); await ready(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in to Build The Proof' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/signup');
  await expect(page.getByRole('link', { name: 'Contact support' })).toHaveAttribute('href', '/contact');
  await page.getByRole('link', { name: 'Open Company Portal' }).click();
  await expect(page).toHaveURL(new RegExp(`^${COMPANY}`));
  await page.goto(`${PUBLIC}/login`); await ready(page);
  // Anywhere on the card works with a mouse, not just the button.
  await page.getByRole('heading', { name: 'Proof Builder', exact: true }).click({ force: true });
  await expect(page).toHaveURL(new RegExp(`^${BUILDER}`));
});

test('sign-up: the highlight follows the pointer and one click continues', async ({ page }) => {
  await page.goto(`${PUBLIC}/signup`); await ready(page);
  const active = page.locator('.join-choice[data-active=true]');
  await expect(active).toContainText('Continue as Proof Builder');
  await page.getByRole('button', { name: 'Continue as Company' }).hover();
  await expect(active).toContainText('Continue as Company');
  await page.getByRole('button', { name: 'Continue as Company' }).click();
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();
  await expect(page.getByText('Company account')).toBeVisible();
  await expect(page.locator('[aria-current=step]')).toContainText('Account');
  await page.getByRole('button', { name: 'change', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Join Build The Proof' })).toBeVisible();
});

test('sign-up: works from the keyboard', async ({ page }) => {
  await page.goto(`${PUBLIC}/signup`); await ready(page);
  await page.getByRole('button', { name: 'Continue as Proof Builder' }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Continue as Company' })).toBeFocused();
  await expect(page.locator('.join-choice[data-active=true]')).toContainText('Continue as Company');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Company account')).toBeVisible();
});

test('sign-up: a company link skips the first step, and mismatched passwords are caught', async ({ page }) => {
  await page.goto(`${PUBLIC}/signup?role=COMPANY_USER`); await ready(page);
  await expect(page.getByText('Company account')).toBeVisible();
  await page.getByLabel('Full name').fill('QA person');
  await page.getByLabel('Email', { exact: true }).fill('qa-mismatch@demo.test');
  await page.getByLabel('Password', { exact: true }).fill('Some-pass-word-1');
  await page.locator('#confirmPassword').fill('Other-pass-word-1');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Passwords do not match' })).toBeVisible();
});

test('signed-out pages fit every width and pass accessibility checks', async ({ page }) => {
  test.setTimeout(240000);
  const pages = [`${PUBLIC}/login`, `${PUBLIC}/signup`, `${PUBLIC}/signup?role=COMPANY_USER`, ...[BUILDER, COMPANY].flatMap(base => [`${base}/login`, `${base}/forgot-password`, `${base}/reset-password`])];
  for (const url of pages) for (const width of [1440, 1024, 390]) {
    await page.setViewportSize({ width, height: width < 640 ? 844 : 900 });
    await page.goto(url); await ready(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow, `${url} at ${width}`).toBeLessThanOrEqual(1);
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(violations.map(v => `${v.id}: ${v.nodes[0].target} ${v.nodes[0].failureSummary?.slice(0, 160)}`), `${url} at ${width}`).toEqual([]);
  }
});
