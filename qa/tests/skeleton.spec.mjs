import { test, expect } from '@playwright/test';
import { login, ready, screenshots } from './helpers.mjs';
import { resolve } from 'node:path';

// The loading skeleton: minimal, accessible, one loading screen during session restore, and it
// goes away once content arrives. API calls are delayed so the loading state can be observed.
const skeleton = '[role=status][aria-busy=true] .sk';

test('builder session restore shows one skeleton shell, then the dashboard', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await page.route('**/api/v1/auth/refresh', async route => { await new Promise(r => setTimeout(r, 1500)); await route.continue(); });
  await page.goto('http://localhost:5002/user/dashboard');
  const shell = page.locator('.sk-shell');
  await expect(shell).toBeVisible();
  await expect(shell).toHaveAttribute('aria-busy', 'true');
  await expect(shell.locator('.sk-sr')).toHaveText(/Restoring your session/);
  // One announced loading region only, and no leftover text-only "Restoring…" screen.
  await expect(page.locator('[role=status][aria-busy=true]')).toHaveCount(1);
  await expect(page.getByText('Restoring your session…', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: resolve(screenshots, 'skeleton-builder-shell.png') });
  await ready(page);
  await expect(page.locator(skeleton)).toHaveCount(0);
  await expect(page.locator('#workspace-nav')).toBeVisible();
});

test('skeleton blocks are neutral, shimmer with a transform, and are hidden from assistive tech', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await page.route('**/api/v1/auth/refresh', async route => { await new Promise(r => setTimeout(r, 2500)); await route.continue(); });
  await page.goto('http://localhost:5002/user/dashboard');
  const block = page.locator('.sk').first();
  await expect(block).toBeVisible();
  const style = await block.evaluate(el => ({ bg: getComputedStyle(el).backgroundColor, after: getComputedStyle(el, '::after').animationName, hidden: el.getAttribute('aria-hidden') }));
  expect(style.bg).toBe('rgb(236, 239, 243)');
  expect(style.after).toBe('sk-shimmer');
  expect(style.hidden).toBe('true');
  await ready(page);
});

test('reduced motion turns the shimmer off', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await login(page, 5002, 'builder1@demo.test');
  await page.route('**/api/v1/auth/refresh', async route => { await new Promise(r => setTimeout(r, 2000)); await route.continue(); });
  await page.goto('http://localhost:5002/user/dashboard');
  const block = page.locator('.sk').first();
  await expect(block).toBeVisible();
  expect(await block.evaluate(el => getComputedStyle(el, '::after').display)).toBe('none');
  await ready(page);
});

test('company session restore and public company directory use the same skeleton', async ({ page }) => {
  await login(page, 5005, 'orbit-commerce-owner@demo.test');
  await page.route('**/api/v1/auth/refresh', async route => { await new Promise(r => setTimeout(r, 1500)); await route.continue(); });
  await page.goto('http://localhost:5005/company/dashboard');
  await expect(page.locator('.sk-shell')).toBeVisible();
  await page.screenshot({ path: resolve(screenshots, 'skeleton-company-shell.png') });
  await ready(page);
  await expect(page.locator(skeleton)).toHaveCount(0);

  await page.unroute('**/api/v1/auth/refresh');
  await page.context().clearCookies();
  await page.route('**/api/v1/public/companies**', async route => { await new Promise(r => setTimeout(r, 1500)); await route.continue(); });
  await page.goto('http://localhost:5001/company-directory');
  await expect(page.locator('[role=status][aria-busy=true] .sk').first()).toBeVisible();
  await page.screenshot({ path: resolve(screenshots, 'skeleton-public-companies.png') });
  await expect(page.locator('[aria-busy=true]')).toHaveCount(0, { timeout: 30000 });
});
