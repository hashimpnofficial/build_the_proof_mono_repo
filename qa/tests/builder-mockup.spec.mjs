import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, ready, inspect, choose } from './helpers.mjs';

// Builder workspace rebuilt to the December 2026 mockups (reference_images/proof_builder).
// Spec: docs/superpowers/specs/2026-12-12-builder-mockup-ui-design.md
const APP = 'http://localhost:5002/user/';
const open = async (page, path) => { await page.goto(APP + path); await page.waitForLoadState('networkidle'); await ready(page); };
const violations = result => result.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);
const accessible = async page => expect(violations(await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze())).toEqual([]);

test.describe('shell', () => {
  test('sidebar switches between slim and wide, remembers the choice, and works from the keyboard', async ({ page }) => {
    await login(page, 5002, 'builder1@demo.test');
    await ready(page);
    const nav = page.locator('#workspace-nav'), toggle = page.getByTestId('sidebar-toggle');
    await expect(nav).toHaveAttribute('data-sidebar', 'rail');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(nav).toHaveAttribute('data-sidebar', 'open');
    await expect(nav.getByText('Applications', { exact: true })).toBeVisible();
    await page.reload(); await ready(page);
    await expect(nav).toHaveAttribute('data-sidebar', 'open');
    expect(violations(await new AxeBuilder({ page }).include('#workspace-nav').withTags(['wcag2a', 'wcag2aa']).analyze())).toEqual([]);
    await page.getByTestId('sidebar-toggle').click();
    await expect(nav).toHaveAttribute('data-sidebar', 'rail');
  });

  test('slim icons keep their names, and the current page is marked', async ({ page }) => {
    await login(page, 5002, 'builder1@demo.test');
    await open(page, 'opportunities');
    const nav = page.locator('#workspace-nav');
    for (const name of ['Home', 'My proofs', 'Explore', 'Opportunities', 'Applications', 'Bookmarks', 'Messages', 'Profile', 'Settings']) await expect(nav.getByRole('link', { name, exact: true })).toBeVisible();
    // Challenges is hidden from builders for now.
    await expect(nav.getByRole('link', { name: 'Challenges', exact: true })).toHaveCount(0);
    await expect(nav.locator('[aria-current=page]')).toHaveCount(1);
    await expect(nav.getByRole('link', { name: 'Opportunities', exact: true })).toHaveAttribute('aria-current', 'page');
    await open(page, 'proofs/new');
    await expect(nav.getByRole('link', { name: 'Create proof' })).toHaveAttribute('aria-current', 'page');
  });

  test('account menu opens fully and offers Sign out', async ({ page }) => {
    await login(page, 5002, 'builder1@demo.test');
    await ready(page);
    await page.locator('#workspace-nav').getByRole('button', { name: 'Account menu' }).click();
    const signOut = page.getByRole('menuitem', { name: 'Sign out' });
    await expect(signOut).toBeVisible();
    const box = await signOut.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(1000);
    await page.keyboard.press('Escape');
    await expect(signOut).toBeHidden();
  });

  test('phone drawer opens, closes on Escape, and closes after choosing a page', async ({ page }) => {
    await login(page, 5002, 'builder1@demo.test');
    await page.setViewportSize({ width: 390, height: 844 });
    await ready(page);
    const menu = page.getByRole('button', { name: 'Open navigation' }), drawer = page.getByRole('dialog', { name: 'Navigation' });
    await menu.click();
    await expect(drawer).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await menu.click();
    await drawer.getByRole('link', { name: 'Bookmarks' }).click();
    await expect(page).toHaveURL(/\/user\/bookmarks/);
    await expect(drawer).toBeHidden();
  });

  test('blocked storage still renders the slim sidebar', async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); });
    await login(page, 5002, 'builder1@demo.test');
    await expect(page.locator('#workspace-nav')).toHaveAttribute('data-sidebar', 'rail');
    await page.getByTestId('sidebar-toggle').click();
    await expect(page.locator('#workspace-nav')).toHaveAttribute('data-sidebar', 'open');
  });
});

test('home: the round shortcuts run in order, with My profile last and Messages before it', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await ready(page);
  const keys = await page.locator('[data-testid^=shortcut-]').evaluateAll(links => links.map(a => a.dataset.testid.replace('shortcut-', '')));
  expect(keys).toEqual(['create', 'proofs', 'opportunities', 'bookmarks', 'applications', 'messages', 'myprofile']);
  await expect(page.getByTestId('shortcut-applications')).toHaveAttribute('href', '/user/applications');
});

test('applications: there is no My challenges tab', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await open(page, 'applications');
  await expect(page.getByRole('tab', { name: /My challenges/ })).toHaveCount(0);
});

test('home: category chips filter the feed and search opens opportunities', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await ready(page);
  const cards = page.getByTestId('explore-card');
  await expect(cards).toHaveCount(20);
  await page.getByRole('button', { name: 'Finance', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Finance', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await ready(page);
  await expect(cards.first()).toContainText('Finance');
  for (const text of await cards.allInnerTexts()) expect(text).toContain('Finance');
  await page.getByRole('searchbox', { name: 'Search opportunities' }).fill('analyst');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/opportunities\?q=analyst/);
  await expect(page.getByRole('searchbox', { name: 'Search opportunities by role' })).toHaveValue('analyst');
});

test('home and explore: the Filters panel narrows the proofs, counts itself and follows See all', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await ready(page);
  const cards = page.getByTestId('explore-card'), panel = page.getByRole('dialog', { name: 'Filter proofs' });
  await expect(cards).toHaveCount(20);
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  for (const width of [1440, 390]) await inspect(page, 'home-filters', width);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await accessible(page);
  const narrowed = page.waitForResponse(r => r.url().includes('/public/proofs?') && r.url().includes('role=analyst'));
  await panel.getByLabel('Role').fill('analyst');
  expect((await narrowed).status()).toBe(200);
  await choose(page, 'Category', 'Finance');
  await panel.getByRole('button', { name: 'Show proofs' }).click(); await expect(panel).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Filters, 2 in use' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Finance', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await ready(page);
  const count = await cards.count(); expect(count).toBeGreaterThan(0); expect(count).toBeLessThan(20);
  await page.getByRole('link', { name: 'See all proofs' }).click();
  await expect(page).toHaveURL(/\/user\/explore\?.*role=analyst/); await ready(page);
  await expect(page.getByRole('button', { name: 'Filters, 2 in use' })).toBeVisible();
  await page.reload(); await ready(page); await expect(page.getByRole('button', { name: 'Filters, 2 in use' })).toBeVisible();
  await page.getByRole('button', { name: 'Filters, 2 in use' }).click(); await panel.getByLabel('Location').fill('Nowhere at all');
  await panel.getByRole('button', { name: 'Show proofs' }).click(); await expect(page.getByRole('heading', { name: 'No proofs match yet' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click(); await expect(cards.first()).toBeVisible();
  await expect(page).toHaveURL(/\/user\/explore$/);
});

test('bookmarks: challenges are not mentioned anywhere', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await open(page, 'bookmarks');
  await expect(page.getByText(/^All \(\d+\)/).first()).toBeVisible();
  await expect(page.locator('main, [role=main]').first()).not.toContainText(/challenge/i);
  const number = async name => Number((await page.getByText(name).first().innerText()).match(/\((\d+)/)[1]);
  expect(await number(/^All \(\d+\)/)).toBe(await number(/^Opportunities \(\d+\)/) + await number(/^Saved proofs \(\d+\)/));
});

test('my proofs: status filter applies and the empty result explains itself', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await open(page, 'proofs');
  await page.getByRole('combobox', { name: 'Proof status' }).click();
  await page.getByRole('option', { name: 'Draft' }).click();
  await ready(page);
  const cards = page.getByTestId('proof-card');
  await expect(cards.first()).toContainText('Draft');
  for (const text of await cards.allInnerTexts()) expect(text).toContain('Draft');
  await page.getByRole('searchbox', { name: 'Search your proofs' }).fill('zzzz-no-such-proof');
  await expect(page.getByRole('heading', { name: 'No proofs match' })).toBeVisible();
});

test('challenges: tabs, filter menu and saving', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await open(page, 'challenges');
  await expect(page.getByRole('region', { name: 'Active challenges' })).toBeVisible();
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await page.getByRole('combobox', { name: 'Format' }).click();
  await page.getByRole('option', { name: '48h sprint' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Filter, on' })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search challenges' }).fill('zzzz-none');
  await expect(page.getByRole('heading', { name: 'No challenges found' })).toBeVisible();
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await expect(page.getByTestId('challenge-card').first()).toBeVisible();
  const save = page.getByTestId('challenge-card').first().getByRole('button', { name: /^(Save|Unsave) / });
  const before = await save.getAttribute('aria-pressed');
  await save.click();
  await expect(save).toHaveAttribute('aria-pressed', before === 'true' ? 'false' : 'true');
  await save.click();
  await expect(save).toHaveAttribute('aria-pressed', before);
});

test('opportunities: categories filter by real job type and show stored details', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await open(page, 'opportunities');
  const cards = page.getByTestId('record-card');
  await expect(cards.first()).toContainText(/\d+ openings?/);
  await page.getByRole('button', { name: /^Internships/ }).click();
  await ready(page);
  for (const text of await cards.allInnerTexts()) expect(text).toContain('Internship');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByRole('button', { name: /^Internships/ })).toHaveAttribute('aria-pressed', 'false');
  await expect(cards.first().getByRole('link', { name: /^Apply now/ })).toHaveAttribute('href', /#apply$/);
});

test('applications: tab numbers match the cards listed', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await open(page, 'applications');
  for (const name of [/^All \(/, /^In progress \(/, /^Not selected \(/, /^Withdrawn \(/]) {
    const tab = page.getByRole('navigation', { name: 'Application status' }).or(page.getByRole('tablist')).getByText(name).first();
    const count = Number((await tab.innerText()).match(/\((\d+)/)[1]);
    await tab.click();
    await expect(page.getByTestId('application-card')).toHaveCount(count);
  }
});

test('bookmarks: removing one updates the count, and it can be put back', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await open(page, 'bookmarks');
  const proofs = page.getByText(/^Saved proofs \(\d+\)/).first();
  await proofs.click(); await ready(page);
  const count = Number((await proofs.innerText()).match(/\d+/)[0]);
  const request = page.waitForRequest(r => r.method() === 'DELETE' && r.url().includes('/bookmarks/proof/'));
  await page.getByRole('button', { name: /^Unsave / }).first().click();
  const { url, headers } = await request.then(r => ({ url: r.url(), headers: r.headers() }));
  await expect(proofs).toHaveText(`Saved proofs (${count - 1})`);
  const restored = await page.evaluate(async ([u, authorization]) => (await fetch(u, { method: 'PUT', credentials: 'include', headers: { authorization } })).status, [url, headers.authorization]);
  expect(restored).toBe(200);
});

test('settings: one Save, instant visibility switches, and delete needs confirmation', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await open(page, 'settings');
  const save = page.getByRole('button', { name: 'Save changes' });
  await expect(save).toBeDisabled();
  const phone = page.getByLabel('Phone number', { exact: true }), old = await phone.inputValue();
  await phone.fill('+91 90000 00001');
  await save.click();
  await expect(page.getByText('Changes saved.')).toBeVisible();
  await phone.fill(old);
  await save.click();
  await expect(save).toBeDisabled();

  const email = page.getByRole('switch', { name: 'Show email address' }), was = await email.isChecked();
  await email.click();
  await expect(page.getByText('Saved.', { exact: true })).toBeVisible();
  await page.reload(); await ready(page);
  await expect(email).toBeChecked({ checked: !was });
  await email.click();
  await expect(page.getByText('Saved.', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Delete account' }).click();
  const dialog = page.getByRole('dialog', { name: /Delete account permanently/ });
  const confirm = dialog.getByRole('button', { name: 'Delete my account forever' });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel('Type DELETE to confirm').fill('DELETE');
  await expect(confirm).toBeDisabled(); // the password is still missing
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
});

test('settings: a visibility change that fails goes back and says so', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await open(page, 'settings?section=privacy');
  const phone = page.getByRole('switch', { name: 'Show phone number' }), was = await phone.isChecked();
  await page.route('**/api/v1/builder-profile', route => (route.request().method() === 'PATCH' ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"INTERNAL","message":"boom"}}' }) : route.continue()));
  await phone.click();
  await expect(page.getByRole('alert').filter({ hasText: /.+/ }).first()).toBeVisible();
  await expect(phone).toBeChecked({ checked: was });
});

test('a new builder sees helpful empty pages', async ({ page }) => {
  await login(page, 5002, 'builder30@demo.test');
  await open(page, 'proofs');
  await expect(page.getByRole('heading', { name: 'Create your first proof' })).toBeVisible();
  await open(page, 'applications');
  await expect(page.getByRole('heading', { name: 'No applications yet' })).toBeVisible();
  await open(page, 'bookmarks');
  await expect(page.getByRole('heading', { name: 'Nothing saved here yet' })).toBeVisible();
});

test('rebuilt pages fit every width and pass accessibility checks', async ({ page }) => {
  test.setTimeout(600000);
  const found = [];
  await login(page, 5002, 'builder1@demo.test');
  for (const mode of ['rail', 'open']) {
    await page.evaluate(m => localStorage.setItem('btp.sidebar', m), mode);
    for (const path of ['dashboard', 'proofs', 'challenges', 'opportunities', 'applications', 'bookmarks', 'settings']) {
      await open(page, path);
      for (const width of [1440, 1024, 390]) await inspect(page, `mockup-${path}-${mode}`, width);
      await page.setViewportSize({ width: 1440, height: 1000 });
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
      found.push(...violations(result).map(v => `${mode} ${path} ${v}`));
    }
  }
  expect(found).toEqual([]);
});
