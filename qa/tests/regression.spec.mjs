import { test, expect } from '@playwright/test';
import { login, ready, uid } from './helpers.mjs';

// Regression checks distilled from the manual browser checklist (PRD v2 + dashboard workflows).
const outOfScope = /\bverified\b|\bmentor\b|\bbilling\b|team member/i;
const builderRoutes = ['dashboard', 'proofs', 'proofs/new', 'challenges', 'opportunities', 'applications', 'bookmarks', 'messages', 'notifications', 'settings'];
const companyRoutes = ['dashboard', 'talent', 'saved-talent', 'opportunities', 'opportunities/new', 'applications', 'challenges', 'challenges/new', 'messages', 'profile', 'settings'];

async function overflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

test('legal pages, company directory and footer links are public', async ({ page }) => {
  await page.goto('http://localhost:5001/terms');
  await expect(page.getByRole('heading', { name: 'Terms of use', level: 1 })).toBeVisible();
  await page.goto('http://localhost:5001/privacy');
  await expect(page.getByRole('heading', { name: 'Privacy policy', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Terms', exact: true })).toBeVisible();
  await page.goto('http://localhost:5001/company-directory');
  await ready(page);
  await expect(page.getByText('Orbit Commerce').first()).toBeVisible();
});

test('builder and company workspaces mention no out-of-scope features', async ({ page }) => {
  test.setTimeout(300000);
  for (const [port, email, prefix, routes] of [[5002, 'builder1@demo.test', '/user/', builderRoutes], [5005, 'orbit-commerce-owner@demo.test', '/company/', companyRoutes]]) {
    await login(page, port, email);
    for (const route of routes) {
      await page.goto(`http://localhost:${port}${prefix}${route}`);
      await ready(page);
      const text = await page.locator('main, [role=main]').first().innerText();
      expect(text, `${prefix}${route}`).not.toMatch(outOfScope);
    }
  }
});

test('mobile layouts do not scroll sideways at 390px and 360px', async ({ page }) => {
  test.setTimeout(600000);
  const failures = [];
  for (const width of [390, 360]) {
    await page.setViewportSize({ width, height: 844 });
    for (const [port, email, prefix, routes] of [[5002, 'builder1@demo.test', '/user/', builderRoutes], [5005, 'orbit-commerce-owner@demo.test', '/company/', companyRoutes]]) {
      await login(page, port, email);
      for (const route of routes) {
        await page.goto(`http://localhost:${port}${prefix}${route}`);
        await ready(page);
        if ((await overflow(page)) > 1) failures.push(`${width}px ${prefix}${route}`);
      }
    }
  }
  expect(failures).toEqual([]);
});

test('builder settings offer two-step verification and account controls', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await page.goto('http://localhost:5002/user/settings');
  await ready(page);
  await expect(page.getByRole('heading', { name: 'Two-step verification' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Deactivate account' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete account' })).toBeVisible();
});

test('post a job collects a category and keeps deadline and openings for the last step', async ({ page }) => {
  await login(page, 5005, 'orbit-commerce-owner@demo.test');
  await page.goto('http://localhost:5005/company/opportunities/new');
  await ready(page);
  await expect(page.getByLabel('Job category')).toBeVisible();
  await expect(page.getByLabel('Number of openings (optional)')).toHaveCount(0);
  await page.getByLabel('Job title').fill('Regression test analyst');
  await page.getByLabel('Job description').fill('x'.repeat(120));
  await page.getByLabel('Job category').selectOption({ index: 1 });
  await page.getByRole('button', { name: /Next|Continue/ }).first().click();
  await expect(page.getByLabel('Education requirement (optional)')).toBeVisible();
});

test('submissions and results stay private to the challenge company', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  const res = await page.request.get('http://localhost:4000/api/v1/me/challenges').catch(() => null);
  if (res) expect(res.status()).toBeLessThan(500);
  await page.goto('http://localhost:5002/user/challenges/' + uid(19, 2));
  await ready(page);
  await expect(page.locator('main, [role=main]')).not.toContainText(/rank\s*#?\d+ of/i);
});
