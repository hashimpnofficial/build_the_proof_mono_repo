import { test, expect } from '@playwright/test';
import { login, ready } from './helpers.mjs';

// Find companies, legal pages, and the missing and broken pages of all three apps.
// Spec: docs/superpowers/specs/2026-12-22-plain-pages-redesign-design.md
const PUBLIC = 'http://localhost:5001';
const cors = origin => ({ 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' });

test('find companies: cards show the cover photo, and a search with no result can be cleared', async ({ page }) => {
  await page.goto(PUBLIC + '/company-directory'); await ready(page);
  const card = page.locator('.directory-card').filter({ hasText: 'Orbit Commerce' });
  await expect.poll(() => card.locator('.directory-cover img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  await page.getByLabel('Search companies').fill('no company has this name');
  await expect(page.getByRole('heading', { name: 'No companies match your search yet.' })).toBeVisible();
  await page.getByRole('button', { name: 'Show all companies' }).click();
  await expect(card).toBeVisible();
  await card.getByRole('link').click();
  await expect(page).toHaveURL(/\/companies\/orbit-commerce$/);
});

test('terms and privacy link to each other, and the page list jumps to a section', async ({ page }) => {
  await page.goto(PUBLIC + '/terms');
  await page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'Challenges' }).click();
  await expect(page.getByRole('heading', { level: 2, name: /Challenges/ })).toBeInViewport();
  await page.getByRole('navigation', { name: 'Legal pages' }).getByRole('link', { name: 'Privacy policy' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible();
});

test('a missing public page answers 404 and keeps the menu', async ({ page }) => {
  for (const path of ['/nope', '/proofs/there-is-no-such-proof']) {
    const response = await page.goto(PUBLIC + path);
    expect(response.status(), path).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'We could not find that page' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toHaveCount(1);
  }
  await page.getByRole('main').getByRole('link', { name: 'Explore proofs' }).click();
  await expect(page).toHaveURL(/\/proofs$/);
});

test('a page that breaks says so and Try again brings it back', async ({ page }) => {
  await page.route('**/public/companies?**', route => route.fulfill({ json: { data: null, meta: {} }, headers: cors(PUBLIC) }));
  await page.goto(PUBLIC + '/company-directory');
  await expect(page.getByRole('heading', { name: 'Something went off track' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toHaveCount(1);
  await page.unroute('**/public/companies?**');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('.directory-card').first()).toBeVisible();
});

for (const [name, origin, prefix, email] of [['builder', 'http://localhost:5002', '/user', 'builder1@demo.test'], ['company', 'http://localhost:5005', '/company', 'orbit-commerce-owner@demo.test']]) {
  test(`${name}: missing and broken pages keep the workspace menu and lead back to the dashboard`, async ({ page }) => {
    expect((await page.goto(origin + '/nope')).status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'We could not find that page' })).toBeVisible();
    await login(page, Number(new URL(origin).port), email);
    await page.route('**/notifications?limit=*', route => route.fulfill({ json: { data: [null], unread: 0 }, headers: cors(origin) }));
    await page.goto(`${origin}${prefix}/notifications`);
    await expect(page.getByRole('heading', { name: 'Something went off track' })).toBeVisible();
    await expect(page.locator('main, [role=main]')).toHaveCount(1);
    await page.goto(`${origin}${prefix}/nope`);
    await expect(page.getByRole('heading', { name: 'This page is not here' })).toBeVisible();
    await page.getByRole('link', { name: 'Go to dashboard' }).click();
    await expect(page).toHaveURL(new RegExp(prefix + '/dashboard'));
  });
}
