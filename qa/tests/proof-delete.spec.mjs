import { test, expect } from '@playwright/test';
import { login, password, ready } from './helpers.mjs';

// Deleting, archiving and restoring from My proofs and from a proof's own page.
const APP = 'http://localhost:5002/user/', API = 'http://localhost:4000/api/v1', EMAIL = 'builder1@demo.test';

/** Publishes a new proof through the API, so no seeded proof is deleted. */
async function published(playwright, title) {
  const api = await playwright.request.newContext({ extraHTTPHeaders: { Origin: 'http://localhost:5002' } });
  try {
    const signedIn = await api.post(API + '/auth/login', { data: { email: EMAIL, password } });
    expect(signedIn.status()).toBe(200);
    const { accessToken } = (await signedIn.json()).data, headers = accessToken ? { Authorization: 'Bearer ' + accessToken } : {};
    const skill = (await (await api.get(API + '/skills?limit=1')).json()).data[0];
    const made = await api.post(API + '/proofs', { headers, data: { title, summary: 'Made by a test', skillIds: [skill.id], contentBlocks: [{ id: 'b-1', type: 'text', value: 'Some work' }] } });
    expect(made.status()).toBe(201);
    const { id } = (await made.json()).data;
    expect((await api.post(`${API}/proofs/${id}/submit`, { headers })).ok()).toBe(true);
    return id;
  } finally { await api.dispose(); }
}
const name = what => `${what} ${Date.now()}`;
const card = (page, title) => page.getByTestId('proof-card').filter({ hasText: title });
const trigger = (page, title) => page.getByRole('button', { name: 'Actions for ' + title });
async function myProofs(page) { await page.goto(APP + 'proofs'); await page.waitForLoadState('networkidle'); await ready(page); }

test('a published proof is deleted from its card', async ({ page, playwright }) => {
  const title = name('Delete from card'); await published(playwright, title);
  await login(page, 5002, EMAIL); await myProofs(page);
  await trigger(page, title).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  const popup = page.getByRole('alertdialog');
  await expect(popup).toContainText(`Delete “${title}”?`);
  await popup.getByRole('button', { name: 'Keep proof' }).click();
  await expect(popup).toBeHidden(); await expect(card(page, title)).toHaveCount(1);

  await trigger(page, title).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await popup.getByRole('button', { name: 'Delete proof' }).click();
  await expect(card(page, title)).toHaveCount(0); await expect(popup).toBeHidden(); await ready(page);
  await page.reload(); await ready(page);
  await expect(card(page, title)).toHaveCount(0);
});

test('a failed delete says why in the popup, and trying again works', async ({ page, playwright }) => {
  const title = name('Delete from page'), id = await published(playwright, title);
  await login(page, 5002, EMAIL);
  await page.goto(APP + 'proofs/' + id); await ready(page);
  await page.route('**/api/v1/proofs/' + id, route => route.request().method() === 'DELETE' ? route.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': 'http://localhost:5002', 'access-control-allow-credentials': 'true' }, body: JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'The server had a problem.' } }) }) : route.fallback());
  await page.getByRole('button', { name: 'More actions' }).filter({ visible: true }).first().click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  const popup = page.getByRole('alertdialog');
  await popup.getByRole('button', { name: 'Delete proof' }).click();
  await expect(popup).toContainText('This proof was not deleted');
  await page.unroute('**/api/v1/proofs/' + id);
  await popup.getByRole('button', { name: 'Try again' }).click();
  await expect(page).toHaveURL(APP + 'proofs'); await ready(page);
  await expect(card(page, title)).toHaveCount(0);
});

test('the card menu closes on Escape and outside clicks, and stays on a short screen', async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 690 });
  await login(page, 5002, EMAIL); await myProofs(page);
  const triggers = page.getByRole('button', { name: /^Actions for / }), menu = page.getByRole('menu').filter({ visible: true });
  await triggers.nth(0).click(); await expect(menu).toHaveCount(1);
  for (const item of await menu.getByRole('menuitem').all()) await expect(item).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape'); await expect(menu).toHaveCount(0);
  await triggers.nth(0).click(); await expect(menu).toHaveCount(1);
  await page.mouse.click(700, 250); await expect(menu).toHaveCount(0);
  // Clicking empty space puts focus on the page area, which must not draw a ring around everything.
  await page.keyboard.press('Shift');
  expect(await page.locator('#astryx-app-shell-main').evaluate(el => getComputedStyle(el).outlineStyle)).toBe('none');
});

test('a proof is archived and restored from its card', async ({ page, playwright }) => {
  const title = name('Archive me'); await published(playwright, title);
  await login(page, 5002, EMAIL); await myProofs(page);
  await trigger(page, title).click(); await page.getByRole('menuitem', { name: 'Archive' }).click();
  await expect(card(page, title)).toContainText('Archived'); await ready(page);
  await trigger(page, title).click();
  // The server refuses changes to an archived proof, so the menu offers none.
  await expect(page.getByRole('menuitem', { name: 'Restore' })).toBeVisible();
  await expect(page.getByRole('menuitemradio')).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Restore' }).click();
  await expect(card(page, title)).toContainText('Published'); await ready(page);
  await trigger(page, title).click(); await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete proof' }).click();
  await expect(card(page, title)).toHaveCount(0);
});
