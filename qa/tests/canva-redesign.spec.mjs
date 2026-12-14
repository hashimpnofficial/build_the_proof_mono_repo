import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, ready, inspect, startFromScratch } from './helpers.mjs';

// Canva-style company workspace: rail + side panel shell, dashboard and forms, plus the builder's proof form.
// The builder shell and pages moved to a newer design; see builder-mockup.spec.mjs.
// Spec: docs/superpowers/specs/2026-11-20-canva-dashboard-redesign-design.md

for (const [port, email] of [[5005, 'orbit-commerce-owner@demo.test']]) {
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

test('required proof fields are announced as required', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await page.goto('http://localhost:5002/user/proofs/new');
  await startFromScratch(page);
  for (const name of [/Project title/i, /Summary/i]) {
    const field = page.getByLabel(name).first();
    const required = await field.evaluate(el => el.required || el.getAttribute('aria-required') === 'true');
    expect(required, String(name)).toBe(true);
  }
});

test('proof type and client or context offer the agreed choices, and the story step is gone', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await page.goto('http://localhost:5002/user/proofs/new');
  await startFromScratch(page);
  await page.getByRole('combobox', { name: 'Proof type', exact: true }).click();
  await expect(page.getByRole('option')).toHaveText(['Document', 'Presentation (PPT)', 'Image', 'Video', 'Audio', 'Code / repository', 'Website / live demo', 'Data / analytics', 'Other']);
  await page.keyboard.press('Escape');
  await page.getByRole('combobox', { name: 'Client or context', exact: true }).click();
  await expect(page.getByRole('option')).toHaveText(['Personal project', 'Client company', 'Hackathon', 'Volunteer', 'Other']);
  await page.getByRole('option', { name: 'Other', exact: true }).click();
  await expect(page.getByLabel(/Describe the context/)).toBeVisible();
  for (const gone of [/Your role/i, /Your contribution/i, /^Duration/]) await expect(page.getByLabel(gone)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Tell your story/ })).toHaveCount(0);
  await expect(page.getByText('Draft proof', { exact: true })).toHaveCount(0);
});

for (const [port, email] of [[5005, 'orbit-commerce-owner@demo.test']]) {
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

for (const [port, email, paths] of [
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
