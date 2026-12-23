import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, ready, inspect } from './helpers.mjs';

// Builder profile, design B (December 2026): a wide header with the facts in boxes, then the work.
const APP = 'http://localhost:5002/user/';
const open = async (page, path) => { await page.goto(APP + path); await page.waitForLoadState('networkidle'); await ready(page); };
const accessible = async page => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`)).toEqual([]);
const header = page => page.getByTestId('profile-header');
const facts = page => page.getByRole('list', { name: 'Profile details' });

test("another builder's profile: facts, two buttons, large work, and no proof or badge counts", async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await open(page, 'builders/rohan-shah');
  await expect(page.getByRole('heading', { level: 1, name: 'Rohan Shah' })).toBeVisible();
  await expect(facts(page).getByRole('listitem').filter({ hasText: 'Category' })).toBeVisible();
  await expect(facts(page)).not.toContainText('Add');
  // Follow and Message, and nothing else.
  await expect(header(page).getByRole('button')).toHaveText([/^\s*Follow(ing)?$/, 'Message']);
  await expect(header(page).getByRole('link', { name: /public page|New proof|Edit/ })).toHaveCount(0);
  await expect(header(page)).toContainText('views'); await expect(header(page)).toContainText('followers'); await expect(header(page)).toContainText('following');
  await expect(header(page)).not.toContainText(/\d+\s*(proofs?|badges?|wins?)\b/);
  await expect(page.getByRole('tab', { name: 'Drafts' })).toHaveCount(0);
  const card = page.getByTestId('work-card').first(); await expect(card).toContainText('views');
  const box = await card.locator('a').first().boundingBox(); expect(box.width / box.height).toBeCloseTo(1.5, 1);
  for (const width of [1440, 1024, 390]) await inspect(page, 'profile-visitor', width);
  await page.setViewportSize({ width: 1440, height: 1000 }); await accessible(page);
  await card.getByRole('link').first().click(); await expect(page).toHaveURL(/\/user\/explore\//);
});

test('your own profile: Edit and Share only, and Add leads to the setting that fills the gap', async ({ page }) => {
  test.setTimeout(120000);
  await login(page, 5002, 'builder7@demo.test');
  const availability = async value => {
    await open(page, 'settings?section=profile');
    await page.getByLabel('Availability').selectOption(value);
    await page.getByRole('button', { name: 'Save profile' }).click(); await expect(page.getByText('Profile saved.')).toBeVisible();
  };
  await availability('');
  await open(page, 'profile');
  await expect(header(page).getByRole('link', { name: 'Edit profile' })).toBeVisible();
  await expect(header(page).getByRole('button')).toHaveText(['Share profile']);
  await expect(page.getByRole('tab', { name: 'Drafts' })).toBeVisible();
  for (const width of [1440, 390]) await inspect(page, 'profile-own', width);
  await page.setViewportSize({ width: 1440, height: 1000 }); await accessible(page);
  await page.getByRole('link', { name: 'Add availability' }).click();
  await expect(page).toHaveURL(/section=profile/); await expect(page.getByLabel('Availability')).toBeVisible();
  await expect(page.getByText('Anyone who can open your profile sees this')).toBeVisible();
  await availability('OPEN_TO_WORK');
  await open(page, 'profile'); await expect(facts(page)).toContainText('Open to work');
  // Another builder sees it too.
  await login(page, 5002, 'builder1@demo.test');
  await open(page, 'builders/priya-menon'); await expect(facts(page)).toContainText('Open to work');
});

test('skills can be changed in Settings and show on the profile', async ({ page }) => {
  test.setTimeout(120000);
  await login(page, 5002, 'builder7@demo.test');
  await open(page, 'settings?section=profile');
  const card = page.getByRole('form', { name: 'Skills' });
  const remove = card.getByRole('button', { name: /^Remove / }).first(), name = (await remove.getAttribute('aria-label')).replace(/^Remove /, '');
  await remove.click(); await card.getByRole('button', { name: 'Save skills' }).click(); await expect(page.getByText('Skills saved.')).toBeVisible();
  await open(page, 'profile'); await expect(page.getByTestId('profile-skills').getByText(name, { exact: true })).toHaveCount(0);
  await open(page, 'settings?section=profile');
  await card.getByRole('button', { name, exact: true }).click(); await card.getByRole('button', { name: 'Save skills' }).click(); await expect(page.getByText('Skills saved.')).toBeVisible();
  await open(page, 'profile'); await expect(page.getByTestId('profile-skills').getByText(name, { exact: true })).toBeVisible();
});
