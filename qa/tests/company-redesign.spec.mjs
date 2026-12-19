import { test, expect } from '@playwright/test';
import { inspect, login, ready } from './helpers.mjs';

// The company portal after the December 2026 redesign: home, post a job, jobs, talent and profile.
const COMPANY = 'http://localhost:5005/company/', owner = 'orbit-commerce-owner@demo.test', viewer = 'orbit-commerce-viewer@demo.test';
const open = async (page, path) => { await page.goto(COMPANY + path); await ready(page); };

/** Calls the API as the signed-in person. */
const api = (page, path, method = 'GET', body) => page.evaluate(async ([path, method, body]) => {
  const base = 'http://localhost:4000/api/v1', json = { 'Content-Type': 'application/json' };
  const session = await (await fetch(base + '/auth/refresh', { method: 'POST', credentials: 'include', headers: json, body: '{}' })).json();
  const response = await fetch(base + path, { method, headers: { ...json, Authorization: 'Bearer ' + session.data.accessToken }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return response.status === 204 ? null : (await response.json()).data;
}, [path, method, body]);
const companyId = async page => (await api(page, '/companies')).find(c => c.displayName === 'Orbit Commerce').id;
const draft = { title: 'Redesign check', type: 'FULL_TIME', workMode: 'REMOTE', experienceLevel: 'MID', description: 'x'.repeat(120) };

test('home: Messages replaces Create challenge, and recent jobs are cards', async ({ page }) => {
  await login(page, 5005, owner); await ready(page);
  const shortcuts = page.locator('.shortcuts');
  await expect(shortcuts.getByRole('link')).toHaveText(['Post a job', 'Find talent', 'Applications', 'Saved talent', 'Messages', 'Company profile']);
  await expect(page.locator('.recent-job')).toHaveCount(3);
  for (const width of [1440, 1024, 390]) await inspect(page, 'company-home', width);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await shortcuts.getByRole('link', { name: 'Messages' }).click();
  await expect(page).toHaveURL(/\/company\/messages/);
});

test('post a job: skills are searched, chosen and removed; long text boxes are gone', async ({ page }) => {
  await login(page, 5005, owner); await open(page, 'opportunities/new');
  await page.getByLabel('Job title').fill('Skill picker check');
  await page.getByLabel('Job category').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByLabel(/^(Responsibilities|Requirements)/)).toHaveCount(0);
  expect(await page.locator('.skill-suggestions button').count()).toBeLessThanOrEqual(8);
  const search = page.getByLabel(/^Required skills/), chosen = page.getByRole('list', { name: 'Chosen skills' });
  await search.fill('typescr'); await page.getByRole('button', { name: 'TypeScript', exact: true }).click();
  await expect(chosen).toContainText('TypeScript'); await expect(search).toHaveValue('');
  // Enter takes the first match and must not move the form to the next step.
  await search.fill('react'); await expect(page.getByRole('button', { name: 'React', exact: true })).toBeVisible(); await search.press('Enter');
  await expect(chosen.getByRole('listitem')).toHaveCount(2);
  for (const width of [1440, 1024, 390]) await inspect(page, 'company-job-skills', width);
  await page.getByRole('button', { name: 'Remove TypeScript' }).click();
  await expect(chosen).not.toContainText('TypeScript');
  await search.fill('zzzz-no-such-skill'); await expect(page.getByText('No skill matches')).toBeVisible();
});

test('post a job: a company without an office can add one and continue with an on-site job', async ({ page }) => {
  await login(page, 5005, owner);
  // Start from a company with no offices, as in the report. Saving goes to the real API.
  await page.route('**/api/v1/companies/*/offices', route => route.request().method() === 'GET' ? route.fulfill({ json: { data: [], meta: { hasMore: false, nextCursor: null } }, headers: { 'access-control-allow-origin': 'http://localhost:5005', 'access-control-allow-credentials': 'true' } }) : route.continue());
  await open(page, 'opportunities/new');
  await page.getByLabel('Job title').fill('On-site check'); await page.getByLabel('Job category').selectOption({ index: 1 });
  const next = page.getByRole('button', { name: 'Continue', exact: true });
  await next.click(); await next.click();
  await expect(page.getByLabel('Office', { exact: true })).toHaveCount(0);
  await page.getByLabel('Work mode').selectOption('ON_SITE');
  await next.click(); await expect(page.getByRole('alert').filter({ hasText: 'Add an office' })).toBeVisible();
  const name = 'QA office ' + Date.now();
  await page.getByLabel('Office name').fill(name); await page.getByLabel('Street address').fill('1 Test Road');
  for (const width of [1440, 390]) await inspect(page, 'company-job-office', width);
  await page.getByLabel('City').fill('Kochi'); await page.getByLabel('City').press('Enter');
  await expect(page.getByLabel(/^Office/).locator('option:checked')).toHaveText(name + ' · Kochi');
  await expect(page.locator('.job-preview h2')).toHaveText('On-site check');
  await next.click(); await expect(page.getByRole('heading', { name: 'Ready to publish?' })).toBeVisible();
  await expect(page.locator('.review-checks .complete')).toContainText(['An office is selected']);
  // The company really has an office, so put that one back as the main office and remove the new one.
  const id = await companyId(page); await page.unrouteAll();
  const offices = await api(page, `/companies/${id}/offices`), isNew = o => o.label.startsWith('QA office');
  await api(page, `/companies/${id}/offices/${offices.find(o => !isNew(o)).id}`, 'PATCH', { isPrimary: true });
  for (const office of offices.filter(isNew)) await api(page, `/companies/${id}/offices/${office.id}`, 'DELETE');
});

test('editing a draft keeps the responsibilities and requirements written before they were removed from the form', async ({ page }) => {
  await login(page, 5005, owner);
  const job = await api(page, `/companies/${await companyId(page)}/opportunities`, 'POST', { ...draft, responsibilities: 'Own the roadmap', requirements: 'Five years' });
  await open(page, 'opportunities/' + job.id + '?edit=1');
  await page.getByLabel('Job title').fill('Redesign check, edited');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Redesign check, edited' })).toBeVisible();
  expect(await api(page, '/opportunities/' + job.id)).toMatchObject({ title: 'Redesign check, edited', responsibilities: 'Own the roadmap', requirements: 'Five years' });
  await api(page, '/opportunities/' + job.id, 'DELETE');
});

test('jobs: search, status, sort and the card menu', async ({ page }) => {
  await login(page, 5005, owner);
  const title = 'Menu check ' + Date.now(), job = await api(page, `/companies/${await companyId(page)}/opportunities`, 'POST', { ...draft, title });
  await open(page, 'opportunities');
  for (const width of [1440, 1024, 390]) await inspect(page, 'company-jobs', width);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByLabel('Search jobs').fill(title);
  const cards = page.locator('.job-card'); await expect(cards).toHaveCount(1); await expect(cards).toContainText('Draft');
  const menu = page.getByRole('button', { name: 'Actions for ' + title });
  await menu.click(); await expect(page.locator('.job-menu-list button')).toHaveText(['Edit', 'Publish', 'Duplicate']);
  await page.keyboard.press('Escape'); await expect(page.locator('.job-menu-list')).toHaveCount(0); await expect(menu).toBeFocused();
  await page.getByLabel('Opportunity status').selectOption('CLOSED'); await expect(page.getByRole('heading', { name: 'No jobs match' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click(); await expect(cards.first()).toBeVisible();
  await page.getByLabel('Opportunity status').selectOption('PUBLISHED'); await expect(cards.first().locator('.badge')).toHaveText('Active');
  await page.getByLabel('Opportunity status').selectOption('DRAFT'); await page.getByLabel('Search jobs').fill(title); await expect(cards).toHaveCount(1);
  await menu.click(); await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByLabel('Job title')).toHaveValue(title);
  await api(page, '/opportunities/' + job.id, 'DELETE');
});

test('a viewer sees jobs and talent but none of the hiring actions', async ({ page }) => {
  await login(page, 5005, viewer); await open(page, 'opportunities');
  await expect(page.locator('.job-card').first()).toBeVisible(); await expect(page.locator('.job-menu')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Post a Job' })).toHaveCount(0);
  await open(page, 'talent'); await expect(page.locator('.talent-card').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Save|Invite|Message) / })).toHaveCount(0);
});

test('find talent: one card per builder, filters on the right, and the card opens the profile', async ({ page }) => {
  await login(page, 5005, owner); await open(page, 'talent');
  const cards = page.locator('.talent-card'); await expect(cards.first()).toBeVisible();
  const names = await cards.locator('h3').allTextContents(), links = await cards.locator('h3 a').evaluateAll(all => all.map(a => a.href));
  expect(names.length).toBeGreaterThan(1); expect(new Set(links).size).toBe(links.length);
  for (const width of [1440, 1024, 390]) await inspect(page, 'company-talent', width);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const filters = await page.locator('.desktop-filters').boundingBox(), first = await cards.first().boundingBox();
  expect(filters.x).toBeGreaterThan(first.x + first.width);
  await page.getByRole('button', { name: 'List view' }).click(); await expect(page.locator('.talent-results.list')).toBeVisible(); await inspect(page, 'company-talent-list', 1440);
  await cards.first().getByRole('heading').getByRole('link').click(); await expect(page).toHaveURL(/\/company\/builders\//);
});

test('saved talent: rows with a saved date, working filters and selection', async ({ page }) => {
  await login(page, 5005, owner); await open(page, 'saved-talent');
  const rows = page.locator('.talent-card.list:not(.unavailable)'); await expect(rows.first()).toContainText('Saved on');
  for (const width of [1440, 1024, 390]) await inspect(page, 'company-saved-talent', width);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await rows.first().getByRole('checkbox').check(); await expect(page.getByRole('button', { name: 'Remove 1' })).toBeEnabled(); await expect(page.getByRole('button', { name: 'Export' })).toBeEnabled();
  await page.locator('.desktop-filters').getByLabel('Location').fill('nowhere-at-all'); await expect(rows).toHaveCount(0);
  await page.locator('.desktop-filters').getByRole('button', { name: 'Reset' }).click(); await expect(rows.first()).toBeVisible();
});

test('company profile: the removed parts are gone and the office address saves', async ({ page }) => {
  await login(page, 5005, owner); await open(page, 'profile');
  await expect(page.getByLabel(/^Legal name/)).toHaveCount(0); await expect(page.getByRole('heading', { name: 'Latest challenges' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Preferences' })).toHaveCount(0);
  for (const width of [1440, 1024, 390]) await inspect(page, 'company-profile', width);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const id = await companyId(page), before = (await api(page, `/companies/${id}/offices`)).find(o => o.isPrimary), legal = (await api(page, '/companies/' + id)).legalName;
  const street = page.getByLabel('Street address'), save = page.getByRole('button', { name: 'Save changes' });
  await expect(street).toHaveValue(before.addressLine1);
  await street.fill(''); await save.click(); await expect(page.getByRole('alert').filter({ hasText: 'both the street address and the city' })).toBeVisible();
  await street.fill('QA street ' + Date.now()); const changed = await street.inputValue();
  const saved = page.waitForResponse(r => r.url().includes('/offices/') && r.request().method() === 'PATCH'); await save.click(); expect((await saved).ok()).toBe(true);
  expect((await api(page, `/companies/${id}/offices`)).find(o => o.id === before.id).addressLine1).toBe(changed);
  expect((await api(page, '/companies/' + id)).legalName).toBe(legal);
  await api(page, `/companies/${id}/offices/${before.id}`, 'PATCH', { addressLine1: before.addressLine1 });
  // The public page switch lives in Settings.
  await open(page, 'settings?section=visibility'); await expect(page.getByRole('switch')).toBeVisible();
});
