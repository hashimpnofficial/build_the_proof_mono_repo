import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, ready, inspect } from './helpers.mjs';

// Canva-style workspace redesign: rail + side panel shell, dashboards and forms.
// Spec: docs/superpowers/specs/2026-11-20-canva-dashboard-redesign-design.md

test('builder sidebar toggles, persists, and is keyboard reachable', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await page.evaluate(() => localStorage.removeItem('btp.sidebar'));
  await page.reload(); await ready(page);
  const toggle = page.locator('.rail-toggle');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#side-panel')).toBeHidden();
  await toggle.click();
  await expect(page.locator('#side-panel')).toBeVisible();
  await page.reload(); await ready(page);
  await expect(page.locator('.rail-toggle')).toHaveAttribute('aria-expanded', 'true');
  await page.locator('.rail-toggle').click();
  await page.reload(); await ready(page);
  await page.keyboard.press('Tab'); // skip link
  await page.keyboard.press('Tab');
  const focused = page.locator('.rail-toggle');
  await expect(focused).toBeFocused();
  expect(await focused.evaluate(el => getComputedStyle(el).outlineStyle)).not.toBe('none');
});

test('storage blocked still renders the rail', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
  });
  await login(page, 5002, 'builder1@demo.test');
  await expect(page.locator('.app-frame')).toHaveAttribute('data-sidebar', 'rail');
  await page.locator('.rail-toggle').click();
  await expect(page.locator('#side-panel')).toBeVisible();
});

test('empty builder sees the profile nudge and create tile, but no numbers', async ({ page }) => {
  await login(page, 5002, 'builder30@demo.test');
  await ready(page);
  await expect(page.locator('.stat-strip')).toHaveCount(0);
  await expect(page.locator('.nudge')).toBeVisible();
  await expect(page.locator('.tile-create')).toBeVisible();
});

test('company viewer has no create button and no recruiting shortcuts', async ({ page }) => {
  await login(page, 5005, 'orbit-commerce-viewer@demo.test');
  await ready(page);
  await expect(page.locator('.rail-create')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Post a job' })).toHaveCount(0);
});

test('company owner gets Post a job as the Create button', async ({ page }) => {
  await login(page, 5005, 'orbit-commerce-owner@demo.test');
  await ready(page);
  await expect(page.locator('.rail-create')).toHaveAttribute('href', '/company/opportunities/new');
});

test('mobile drawer opens from the menu and closes on Escape', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.locator('.mobile-nav-dialog')).toHaveAttribute('open', '');
  await page.keyboard.press('Escape');
  await expect(page.locator('.mobile-nav-dialog')).not.toHaveAttribute('open', '');
});

for (const [port, email, paths] of [
  [5002, 'builder1@demo.test', ['/user/dashboard', '/user/settings', '/user/proofs/new']],
  [5005, 'orbit-commerce-owner@demo.test', ['/company/dashboard', '/company/settings']],
]) {
  test(`no overflow and no axe violations: ${email}`, async ({ page }) => {
    await login(page, port, email);
    for (const path of paths) {
      await page.goto(`http://localhost:${port}${path}`); await page.waitForLoadState('networkidle');
      const label = 'after' + path.replaceAll('/', '-');
      for (const width of [1440, 1024, 390]) await inspect(page, label, width);
      await page.setViewportSize({ width: 1440, height: 1000 });
      if (path.endsWith('dashboard')) {
        const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
        expect(result.violations.map(v => `${v.id}: ${v.nodes.length}`)).toEqual([]);
      }
    }
  });
}
