import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { login, ready } from './helpers.mjs';
import { resolve } from 'node:path';
import { screenshots } from './helpers.mjs';

// Needs the GitHub stub (qa/fixtures/github-stub.mjs on :4010) and the API started with
// GITHUB_CLIENT_ID/SECRET=stub, GITHUB_API_URL and GITHUB_OAUTH_URL=http://127.0.0.1:4010.
const container = process.env.QA_CONTAINER ?? 'buildproof-qa-20261007';
const sql = query => execFileSync('docker', ['exec', container, 'psql', '-U', 'build_proof', '-d', 'build_proof_demo', '-At', '-c', query], { encoding: 'utf8' }).trim();
const EMAIL = 'builder3@demo.test';

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => { sql(`DELETE FROM github_connections WHERE "userId" = (SELECT id FROM users WHERE email = '${EMAIL}')`); });

async function openChooser(page) {
  await page.goto('http://localhost:5002/user/proofs/new');
  await expect(page.getByRole('heading', { name: 'How do you want to start?' })).toBeVisible();
}

test('connect GitHub, pick a repository and review what was extracted', async ({ page }) => {
  test.setTimeout(180000);
  await login(page, 5002, EMAIL);
  await openChooser(page);
  await page.screenshot({ path: resolve(screenshots, 'github-1-chooser.png') });

  await page.getByRole('button', { name: /Import from GitHub/ }).click();
  await expect(page.getByRole('heading', { name: 'Connect your GitHub account' })).toBeVisible();
  await page.getByRole('button', { name: 'Connect GitHub' }).click();

  // GitHub (the stub) approves, the API stores the grant and sends us back to the picker.
  await page.waitForURL(/\/user\/proofs\/new\?source=github&github=connected/);
  const pocket = page.getByRole('button', { name: /qa-dev\/pocket-budget/ });
  const secret = page.getByRole('button', { name: /qa-dev\/secret-notes/ });
  await expect(pocket).toBeVisible();
  await expect(secret).toContainText('Private');
  await expect(page.getByText('Signed in to GitHub as')).toContainText('@qa-dev');
  await page.screenshot({ path: resolve(screenshots, 'github-2-picker.png') });

  // The token is stored encrypted, never in the clear.
  const stored = sql(`SELECT "accessTokenEnc" FROM github_connections WHERE login = 'qa-dev' AND "userId" = (SELECT id FROM users WHERE email = '${EMAIL}')`);
  expect(stored).toMatch(/^v1:/);
  expect(stored).not.toContain('gho_stub_token');

  await page.getByLabel('Search your repositories').fill('secret');
  await expect(pocket).toHaveCount(0);
  await expect(secret).toBeVisible();
  await page.getByLabel('Search your repositories').fill('');
  await expect(pocket).toBeVisible();

  await pocket.click();
  const panel = page.getByRole('region', { name: 'Imported from GitHub' });
  await expect(panel).toContainText('Imported from qa-dev/pocket-budget');
  await expect(panel).toContainText('README');
  await expect(panel).toContainText('package.json');

  // Step 1: everything the repository states is filled in. Role, contribution and duration are no longer asked for.
  await expect(page.getByLabel(/Project title/i)).toHaveValue('Pocket Budget');
  await expect(page.getByLabel(/Summary/)).toHaveValue('Budgeting for flatmates');
  await expect(page.getByRole('combobox', { name: 'Proof type', exact: true })).toContainText('Code / repository');
  for (const gone of [/Your contribution/i, /Your role/i, /^Duration/]) await expect(page.getByLabel(gone)).toHaveCount(0);

  // Nothing required is outstanding; only optional prompts remain.
  await expect(panel).not.toContainText('We could not find these');
  await expect(panel).toContainText('Worth adding if you can');
  await page.screenshot({ path: resolve(screenshots, 'github-3-editor-prefilled.png'), fullPage: true });

  // There is no story step: Upload your work leads straight to Skills and tools.
  await expect(page.getByRole('button', { name: /Tell your story/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();

  // Step 3: tools from languages, dependencies and topics; skills matched against the catalogue.
  const tools = page.getByRole('list', { name: 'Tools added' });
  for (const tool of ['TypeScript', 'CSS', 'Next.js', 'React', 'Prisma']) await expect(tools.getByText(tool, { exact: true })).toBeVisible();
  await expect(page.locator('.skill-chip-on').filter({ hasText: 'TypeScript' })).toBeVisible();
  await expect(page.locator('.skill-chip-on').filter({ hasText: 'React' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Category', exact: true })).not.toContainText('Select a category');

  // Saving creates the proof and attaches the repository and live demo as evidence.
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Draft saved' })).toBeVisible();
  await page.getByRole('button', { name: /Upload your work/ }).click();
  await expect(page.getByText('GitHub repository').first()).toBeVisible();
  await expect(page.getByText('Live demo').first()).toBeVisible();

  await page.getByRole('button', { name: 'Publish proof' }).click();
  await page.waitForURL(/\/user\/proofs\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Pocket Budget' }).first()).toBeVisible();
  await page.screenshot({ path: resolve(screenshots, 'github-4-published.png') });
});

test('a sparse repository asks for exactly what it could not supply', async ({ page }) => {
  test.setTimeout(180000);
  await login(page, 5002, EMAIL);
  await openChooser(page);
  await page.getByRole('button', { name: /Import from GitHub/ }).click();
  await page.getByRole('button', { name: /qa-dev\/secret-notes/ }).click();

  const panel = page.getByRole('region', { name: 'Imported from GitHub' });
  await expect(panel).toContainText('Imported from qa-dev/secret-notes (private)');
  await expect(page.getByLabel(/Project title/i)).toHaveValue('Secret Notes');

  await expect(panel).toContainText('We could not find these in your repository');
  await expect(panel.getByRole('button', { name: /one-line summary/ })).toBeVisible();
  // The story fields left the editor, so they are never asked for.
  for (const gone of [/A description/, /Key outcomes/, /Your contribution/]) await expect(panel.getByRole('button', { name: gone })).toHaveCount(0);
  const publish = page.getByRole('button', { name: 'Publish proof' });
  await expect(publish).toBeDisabled();
  await page.screenshot({ path: resolve(screenshots, 'github-5-missing.png'), fullPage: true });

  // Each gap jumps to the right step; filling it removes it from the list.
  await panel.getByRole('button', { name: /one-line summary/ }).click();
  await page.getByLabel(/Summary/).fill('Private notes with end-to-end encryption.');
  await expect(panel.getByRole('button', { name: /one-line summary/ })).toHaveCount(0);

  // Category and skills are the builder's call when the catalogue has no match for the repository's tools.
  await page.getByRole('button', { name: /Skills and tools/i }).click();
  const category = page.getByRole('combobox', { name: 'Category', exact: true });
  if ((await category.textContent()).includes('Select a category')) { await category.click(); await page.getByRole('option').first().click(); }
  if (await page.locator('.skill-chip-on').count() === 0) {
    await page.locator('.skill-suggestions button.skill-chip').first().click();
  }
  await expect(panel).not.toContainText('We could not find these');
  await expect(publish).toBeEnabled();

  await publish.click();
  await page.waitForURL(/\/user\/proofs\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Secret Notes' }).first()).toBeVisible();
});

test('a failed GitHub connection explains itself and leaves the manual path open', async ({ page }) => {
  await login(page, 5002, EMAIL);
  await page.goto('http://localhost:5002/user/proofs/new?source=github&github=error');
  await expect(page.getByRole('alert').filter({ hasText: 'GitHub could not be connected' })).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: /Start from scratch/ }).click();
  await expect(page.getByLabel(/Project title/i)).toHaveValue('');
});

test('a tampered or expired connect link is rejected and nothing is stored', async ({ page }) => {
  await login(page, 5002, 'builder4@demo.test');
  const before = sql(`SELECT count(*) FROM github_connections`);
  const response = await page.request.get('http://localhost:4000/api/v1/github/callback?code=stub-code&state=forged.state', { maxRedirects: 0 });
  expect(response.status()).toBe(302);
  expect(response.headers().location).toContain('github=error');
  expect(sql(`SELECT count(*) FROM github_connections`)).toBe(before);
});

test('disconnecting GitHub removes the stored grant', async ({ page }) => {
  await login(page, 5002, EMAIL);
  await page.goto('http://localhost:5002/user/settings?section=connected');
  await ready(page);
  await expect(page.getByText('Connected as')).toContainText('@qa-dev');
  await page.screenshot({ path: resolve(screenshots, 'github-6-settings.png') });
  await page.getByRole('button', { name: 'Disconnect GitHub' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'GitHub disconnected' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Connect GitHub' })).toBeVisible();
  expect(sql(`SELECT count(*) FROM github_connections WHERE "userId" = (SELECT id FROM users WHERE email = '${EMAIL}')`)).toBe('0');
});
