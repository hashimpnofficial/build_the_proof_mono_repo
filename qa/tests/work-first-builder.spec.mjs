import { execFileSync } from 'node:child_process';
import { test, expect } from '@playwright/test';
import { login, password, ready, uid } from './helpers.mjs';

// Job, application, following and notification pages in the "Work First" design.
// Spec: docs/superpowers/specs/2026-12-22-plain-pages-redesign-design.md
const APP = 'http://localhost:5002/user/', API = 'http://localhost:4000/api/v1';
const container = process.env.QA_CONTAINER ?? 'buildproof-qa-20261007';
const sql = query => execFileSync('docker', ['exec', container, 'psql', '-U', 'build_proof', '-d', 'build_proof_demo', '-At', '-c', query], { encoding: 'utf8' }).trim();
const open = async (page, path) => { await page.goto(APP + path); await page.waitForLoadState('networkidle'); await ready(page); };
const main = page => page.locator('main, [role=main]').first();

test('application: shows the work sent and the coming interview with its link', async ({ page }) => {
  await login(page, 5002, 'builder3@demo.test');
  await open(page, 'applications/' + uid(16, 2));
  await expect(page.getByRole('list', { name: 'Application progress' }).getByRole('listitem')).toHaveCount(5);
  const ticket = page.getByRole('region', { name: 'Next interview' });
  await expect(ticket).toContainText('45 minutes with Orbit Commerce');
  await expect(ticket.getByRole('link', { name: 'Open meeting link' })).toHaveAttribute('href', 'https://example.com/demo-meeting');
  const work = page.getByTestId('sent-proof').first();
  await expect(work.locator('img')).toBeVisible();
  await expect(work.getByRole('link', { name: /^View proof: / })).toHaveAttribute('href', /\/proofs\/demo-project-/);
});

test('application: the company message reaches the builder; the private note and reason do not', async ({ page, playwright }) => {
  const id = uid(16, 3), message = 'Thank you for showing us your dashboard work. We chose someone with more retail experience.';
  const reason = 'Private reason: salary range did not match our budget.';
  const company = await playwright.request.newContext({ extraHTTPHeaders: { Origin: 'http://localhost:5005' } });
  const signedIn = await company.post(API + '/auth/login', { data: { email: 'orbit-commerce-owner@demo.test', password } });
  expect(signedIn.status()).toBe(200);
  const { accessToken } = (await signedIn.json()).data, headers = accessToken ? { Authorization: 'Bearer ' + accessToken } : {};
  const application = (await (await company.get(API + '/applications/' + id, { headers })).json()).data;
  if (application.stage !== 'REJECTED') {
    const rejected = await company.post(`${API}/applications/${id}/reject`, { headers, data: { reason, candidateMessage: message, expectedUpdatedAt: application.updatedAt } });
    expect(rejected.ok()).toBe(true);
  }
  await company.dispose();

  await login(page, 5002, 'builder4@demo.test');
  await open(page, 'applications/' + id);
  await expect(page.getByRole('region', { name: 'Message from Orbit Commerce' })).toContainText(message);
  await expect(page.getByText('You were not selected for this role')).toBeVisible();
  await expect(main(page)).not.toContainText('Private reason');
  await expect(main(page)).not.toContainText('Strong project evidence');
  await expect(page.getByRole('button', { name: 'Withdraw application' })).toHaveCount(0);
});

test('job: pay and deadline are shown, and picking work then agreeing sends an application', async ({ page }) => {
  const builder = uid(1, 11), job = uid(15, 0);
  sql(`DELETE FROM applications WHERE "builderId" = '${builder}' AND "opportunityId" = '${job}'`);
  await login(page, 5002, 'builder12@demo.test');
  await open(page, 'opportunities/orbit-commerce/demo-role-1#apply');
  const facts = page.getByRole('list', { name: 'About this role' });
  await expect(facts).toContainText('₹50,000 to ₹85,000');
  await expect(facts).toContainText('Pay each month');
  await expect(facts).toContainText(/Last day to apply|Closes in/);

  const send = page.getByRole('button', { name: 'Send application' }), choice = page.getByTestId('proof-choice').and(page.locator(':enabled')).first();
  await choice.click();
  await expect(choice).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('1 of 5 chosen')).toBeVisible();
  await expect(send).toBeDisabled();
  await page.getByRole('checkbox', { name: /^I agree to share/ }).check();
  await page.getByLabel(/^Note to Orbit Commerce/).fill('My dashboard proof fits this role best.');
  await send.click();
  await expect(page.getByRole('heading', { name: 'Your application was sent' })).toBeVisible();
  await page.getByRole('link', { name: 'Track this application' }).click();
  await expect(page).toHaveURL(/\/user\/applications\/[a-f0-9-]+$/);
  await expect(page.getByText('My dashboard proof fits this role best.')).toBeVisible();
});

test('following: unfollow and follow again from the list', async ({ page }) => {
  sql(`INSERT INTO builder_follows (id, "builderId", "followerId", "createdAt") VALUES ('${uid(90, 1)}', '${uid(1, 6)}', '${uid(1, 11)}', now()) ON CONFLICT DO NOTHING`);
  await login(page, 5002, 'builder12@demo.test');
  await open(page, 'following');
  await expect(page.getByRole('heading', { level: 1, name: 'Builders you follow' })).toBeVisible();
  const button = main(page).getByRole('button', { name: /^Follow(ing)? / }).first();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
});

test('notifications: grouped by day, and one can be marked read', async ({ page }) => {
  sql(`UPDATE workspace_notifications SET "readAt" = NULL, "createdAt" = now() WHERE id = '${uid(25, 12)}'`);
  await login(page, 5002, 'builder1@demo.test');
  await open(page, 'notifications');
  const today = page.getByRole('region', { name: 'Today' }), read = today.getByRole('button', { name: /^Mark read: / }), before = await read.count();
  expect(before).toBeGreaterThan(0);
  await read.first().click();
  await expect(read).toHaveCount(before - 1);
});
