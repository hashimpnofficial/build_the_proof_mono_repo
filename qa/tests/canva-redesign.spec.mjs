import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, ready, inspect, startFromScratch } from './helpers.mjs';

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

for (const [port, email] of [[5002, 'builder1@demo.test'], [5005, 'orbit-commerce-owner@demo.test']]) {
  test(`desktop account menu is fully visible and Sign out is clickable: ${port}`, async ({ page }) => {
    await login(page, port, email);
    await ready(page);
    // The Next.js dev-mode badge sits in the bottom-left corner on dev servers only; keep it out of the way.
    await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });
    await page.locator('.rail .account-pop > summary').click();
    const signOut = page.locator('.rail .account-pop-panel').getByRole('button', { name: /Sign out/ });
    await expect(signOut).toBeVisible();
    // A real pointer at the button's centre must hit the button, not content behind a clipped panel.
    const hit = await signOut.evaluate(el => { const r = el.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return el.contains(top); });
    expect(hit).toBe(true);
    expect(await page.locator('.rail').evaluate(el => el.scrollLeft)).toBe(0);
  });
}

test('side panel passes contrast checks when open', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await ready(page);
  await page.locator('.rail-toggle').click();
  await expect(page.locator('#side-panel .recent-list, #side-panel .side-panel-note').first()).toBeVisible();
  const result = await new AxeBuilder({ page }).include('#side-panel').withTags(['wcag2a', 'wcag2aa']).analyze();
  await page.locator('.rail-toggle').click();
  expect(result.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`)).toEqual([]);
});

test('required proof fields are announced as required', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await page.goto('http://localhost:5002/user/proofs/new');
  await startFromScratch(page);
  for (const name of [/Project title/i, /Summary/i, /Your contribution/i]) {
    const field = page.getByLabel(name).first();
    const required = await field.evaluate(el => el.required || el.getAttribute('aria-required') === 'true');
    expect(required, String(name)).toBe(true);
  }
});

for (const [port, email] of [[5002, 'builder1@demo.test'], [5005, 'orbit-commerce-owner@demo.test']]) {
  test(`mobile drawer: taps inside stay open, the backdrop closes it, and the menu icon is centred: ${port}`, async ({ page }) => {
    await login(page, port, email);
    await page.setViewportSize({ width: 390, height: 844 });
    await ready(page);
    const menu = page.getByRole('button', { name: 'Open navigation' });
    const offset = await menu.evaluate(el => { const b = el.getBoundingClientRect(), i = el.querySelector('svg').getBoundingClientRect(); return Math.abs((b.left + b.width / 2) - (i.left + i.width / 2)); });
    expect(offset).toBeLessThan(2);
    await menu.click();
    const dialog = page.locator('.mobile-nav-dialog');
    await expect(dialog).toHaveAttribute('open', '');
    const box = await dialog.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height - 40); // empty area below the links
    await expect(dialog).toHaveAttribute('open', '');
    await page.mouse.click(385, 400); // backdrop, right of the drawer
    await expect(dialog).not.toHaveAttribute('open', '');
  });
}

test('side panel says recent proofs failed to load instead of showing the empty state', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await ready(page);
  await page.route('**/api/v1/proofs?limit=6**', route => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"message":"boom"}}' }));
  await page.locator('.rail-toggle').click();
  await expect(page.locator('#side-panel')).toContainText(/couldn.t load/i);
  await expect(page.locator('#side-panel')).not.toContainText('Your proofs will appear here');
  await page.locator('.rail-toggle').click();
});

test('the new-proof page marks the Create button as current', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await page.goto('http://localhost:5002/user/proofs/new');
  await startFromScratch(page);
  await expect(page.locator('.rail-create')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.rail-link[aria-current=page]')).toHaveCount(0);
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
