import { test, expect } from '@playwright/test';
import { inspect, login, ready, uid } from './helpers.mjs';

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
  await page.getByLabel('Opportunity status').selectOption('DRAFT');
  // The menu closes when the list reloads, so wait for the search itself, not only for one card.
  const searched = page.waitForResponse(r => r.url().includes('/opportunities?') && r.url().includes('Menu')); await page.getByLabel('Search jobs').fill(title); await searched; await ready(page); await expect(cards).toHaveCount(1);
  await menu.click(); await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByLabel('Job title')).toHaveValue(title);
  await api(page, '/opportunities/' + job.id, 'DELETE');
});

test('a viewer sees jobs and talent but none of the hiring actions', async ({ page }) => {
  await login(page, 5005, viewer); await open(page, 'opportunities');
  await expect(page.locator('.job-card').first()).toBeVisible(); await expect(page.locator('.job-menu')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Post a Job' })).toHaveCount(0);
  await open(page, 'talent'); const work = page.locator('.talent-proof'); await expect(work.first()).toBeVisible();
  await work.first().getByRole('heading').getByRole('link').click(); await expect(page).toHaveURL(/\/proofs\//); await ready(page);
  await expect(page.getByRole('button', { name: /^(Hire|Save|Message)/ })).toHaveCount(0);
});

test('find talent: five proofs in a row, filters on top, then the proof and the builder', async ({ page }) => {
  await login(page, 5005, owner); await open(page, 'talent');
  const work = page.locator('.talent-proof'); await expect(work.nth(5)).toBeVisible();
  for (const width of [1440, 1024, 390]) await inspect(page, 'company-talent', width);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const tops = await work.evaluateAll(all => all.slice(0, 6).map(el => Math.round(el.getBoundingClientRect().top)));
  expect(new Set(tops.slice(0, 5)).size).toBe(1); expect(tops[5]).toBeGreaterThan(tops[0]);
  const filters = page.locator('.talent-filter-row');
  expect((await filters.boundingBox()).y).toBeLessThan(tops[0]);
  await expect(filters.locator('label')).toHaveText([/^Category/, /^Skill/, /^Role keyword/, /^Location/, /^Availability/]);
  await expect(page.getByRole('button', { name: /Invite/ })).toHaveCount(0);

  await filters.getByLabel('Location').fill('nowhere-at-all'); await expect(work).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear all' }).click(); await expect(work.first()).toBeVisible();
  await filters.getByLabel('Category').selectOption({ index: 1 }); await expect(page).toHaveURL(/category=/); await expect(work.first()).toBeVisible();
  const chosen = await filters.getByLabel('Category').inputValue();
  await work.first().getByRole('heading').getByRole('link').click(); await expect(page).toHaveURL(/\/company\/builders\/[^/]+\/proofs\//); await ready(page);
  await page.getByRole('link', { name: 'Back to Find Talent' }).click(); await expect(page).toHaveURL(/\/company\/talent\?/);
  await expect(filters.getByLabel('Category')).toHaveValue(chosen);
  await work.first().getByRole('heading').getByRole('link').click(); await ready(page);
  await page.getByRole('link', { name: /'s profile$/ }).first().click(); await expect(page).toHaveURL(/\/company\/builders\/[^/]+$/);
});

test('hire: pick a job on the proof page, send, and the builder receives the invitation', async ({ page }) => {
  await login(page, 5005, owner); await open(page, 'talent');
  await page.goto('http://localhost:5005/company/builders/' + uid(1, 1) + '/proofs/' + uid(6, 1)); await ready(page);
  await page.getByRole('button', { name: 'Hire', exact: true }).first().click();
  const panel = page.getByRole('dialog', { name: /^Hire / }); await expect(panel.getByRole('button', { name: 'Send invitation' })).toBeDisabled();
  await panel.getByLabel('Job').selectOption({ index: 1 }); const job = await panel.getByLabel('Job').locator('option:checked').textContent();
  await panel.getByLabel(/^Message/).fill('Your checkout work is what we need.'); await inspect(page, 'company-hire', 390); await inspect(page, 'company-hire', 1440);
  await panel.getByRole('button', { name: 'Send invitation' }).click(); await expect(page.getByText(/has been invited to apply/)).toBeVisible();
  await login(page, 5002, 'builder2@demo.test');
  const invites = await api(page, '/opportunity-invites?status=PENDING&limit=50');
  expect(invites.some(i => i.opportunity.title === job && i.message === 'Your checkout work is what we need.')).toBe(true);
});

test('sidebar: icons only when closed, one list of names when open; the account menu is in the top bar', async ({ page }) => {
  await login(page, 5005, owner); await ready(page); await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });
  const side = page.getByRole('complementary', { name: 'Company navigation' });
  await expect(side.getByRole('link', { name: 'Challenges' })).toHaveCount(0);
  const names = () => side.getByText('Find talent', { exact: true }).evaluateAll(all => all.filter(el => el.getBoundingClientRect().width > 2).length);
  const signOutOnTop = async () => {
    const top = page.getByRole('banner').first(); await top.getByLabel('Account menu').click(); const out = top.getByRole('button', { name: 'Sign out' }); await expect(out).toBeVisible();
    expect(await out.evaluate(el => { const r = el.getBoundingClientRect(); return [0.05, 0.5, 0.95].every(x => el.contains(document.elementFromPoint(r.left + r.width * x, r.top + r.height / 2))); })).toBe(true);
    await page.keyboard.press('Escape'); await expect(out).toBeHidden();
  };
  expect(await names()).toBe(0); await signOutOnTop();
  await side.getByRole('button', { name: 'Open side panel', exact: true }).click();
  await expect(side.getByRole('link', { name: 'Find talent' })).toHaveCount(1); expect(await names()).toBe(1); await signOutOnTop();
  await inspect(page, 'company-sidebar-open', 1440);
  await side.getByRole('button', { name: 'Close side panel' }).click(); await expect(side.getByRole('button', { name: 'Open side panel', exact: true })).toBeFocused();
});

test('saved talent: rows with a saved date, working filters and selection', async ({ page }) => {
  await login(page, 5005, owner); await open(page, 'saved-talent');
  const rows = page.locator('.talent-row:not(.unavailable)'); await expect(rows.first()).toContainText('Saved on');
  for (const width of [1440, 1024, 390]) await inspect(page, 'company-saved-talent', width);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await rows.first().getByRole('checkbox').check(); await expect(page.getByRole('button', { name: 'Remove 1' })).toBeEnabled(); await expect(page.getByRole('button', { name: 'Export' })).toBeEnabled();
  await expect(page.getByRole('button', { name: /Invite/ })).toHaveCount(0);
  await page.locator('.talent-filter-row').getByLabel('Location').fill('nowhere-at-all'); await expect(rows).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear all' }).click(); await expect(rows.first()).toBeVisible();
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
