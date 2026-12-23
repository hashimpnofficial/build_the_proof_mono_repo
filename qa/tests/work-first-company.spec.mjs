import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { login, ready, uid } from './helpers.mjs';

// Job, candidate review, office and notification pages in the "Work First" design.
// Spec: docs/superpowers/specs/2026-12-22-plain-pages-redesign-design.md
const APP = 'http://localhost:5005/company/', OWNER = 'orbit-commerce-owner@demo.test', JOB = uid(15, 0);
const container = process.env.QA_CONTAINER ?? 'buildproof-qa-20261007';
const sql = query => execFileSync('docker', ['exec', container, 'psql', '-U', 'build_proof', '-d', 'build_proof_demo', '-At', '-c', query], { encoding: 'utf8' }).trim();
const open = async (page, path) => { await page.goto(APP + path); await page.waitForLoadState('networkidle'); await ready(page); };
const work = page => page.getByTestId('candidate-work');

test('job: pay, deadline and hiring manager are shown, with the work candidates sent', async ({ page }) => {
  await login(page, 5005, OWNER);
  await open(page, 'opportunities/' + JOB);
  const facts = page.getByRole('list', { name: 'About this job' });
  await expect(facts).toContainText('₹50,000 to ₹85,000');
  await expect(facts).toContainText('Pay each month');
  await expect(facts).toContainText(/Closes |Deadline has passed/);
  await expect(facts).toContainText('Hiring manager');
  await expect(work(page).first().locator('img').first()).toBeVisible();
  await page.getByRole('link', { name: 'View applications' }).click();
  await expect(page).toHaveURL(new RegExp('/company/applications\\?job=' + JOB));
  await expect(page.getByRole('heading', { level: 1, name: 'Frontend engineer' })).toBeVisible();
});

test('review: the candidate photo and work load, next candidate works, and Back returns to the list', async ({ page }) => {
  await login(page, 5005, OWNER);
  await open(page, 'applications?job=' + JOB);
  const count = await work(page).count();
  expect(count).toBeGreaterThan(1);
  const second = await work(page).nth(1).getByRole('heading').innerText();
  await work(page).first().getByRole('link').click();
  const panel = page.getByRole('complementary', { name: 'Candidate and decision' });
  await expect(panel).toBeVisible();
  await expect(page.getByRole('button', { name: /^Look closer: / }).locator('img')).toBeVisible();
  await expect(page.getByText(`1 of ${count}`)).toBeVisible();
  await page.getByRole('link', { name: 'Next candidate' }).click();
  await expect(page.getByText(`2 of ${count}`)).toBeVisible();
  await expect(panel.getByRole('heading', { level: 1 })).toHaveText(second.replace(/\s+/g, ' ').replace(/^Review /, '').replace(/ ?: .*$/, '').trim());
  await page.goBack(); await page.goBack();
  await expect(work(page)).toHaveCount(count);
});

test('review: moving back needs a reason, and the new stage shows in the list', async ({ page }) => {
  const before = sql(`SELECT stage FROM applications WHERE id = '${uid(16, 0)}'`);
  sql(`UPDATE applications SET stage = 'UNDER_REVIEW' WHERE id = '${uid(16, 0)}'`);
  try {
    await login(page, 5005, OWNER);
    await open(page, `applications?job=${JOB}&candidate=${uid(16, 0)}`);
    await page.getByRole('button', { name: 'Change stage' }).click();
    const form = page.locator('form').filter({ has: page.getByLabel(/^New stage/) }), save = form.getByRole('button', { name: 'Change stage' });
    await form.getByLabel(/^New stage/).selectOption('APPLIED');
    await expect(save).toBeDisabled();
    await form.getByLabel(/^New stage/).selectOption('SHORTLISTED');
    await save.click();
    await expect(page.getByRole('status').filter({ hasText: 'Stage changed to shortlisted.' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Application progress' }).locator('[aria-current=step]')).toHaveText('Shortlist');
    await page.getByRole('navigation', { name: 'Candidates' }).getByRole('link', { name: 'Frontend engineer' }).click();
    await expect(work(page).filter({ hasText: 'Aisha Patel' })).toContainText('Shortlisted');
  } finally { sql(`UPDATE applications SET stage = '${before}' WHERE id = '${uid(16, 0)}'`); }
});

test('a viewer sees the work but no decisions or private notes box', async ({ page }) => {
  await login(page, 5005, 'orbit-commerce-viewer@demo.test');
  await open(page, `applications?job=${JOB}&candidate=${uid(16, 0)}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Aisha Patel' })).toBeVisible();
  for (const name of ['Schedule interview', 'Change stage', 'Reject', 'Save notes']) await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
});

test('offices and notifications: main office is marked, and one update can be marked read', async ({ page }) => {
  await login(page, 5005, OWNER);
  await open(page, 'offices');
  await expect(page.getByText('Main office')).toBeVisible();
  const user = sql(`SELECT id FROM users WHERE email = '${OWNER}'`);
  sql(`UPDATE workspace_notifications SET "readAt" = NULL, "createdAt" = now() WHERE id = (SELECT id FROM workspace_notifications WHERE "userId" = '${user}' ORDER BY id LIMIT 1)`);
  await open(page, 'notifications');
  const read = page.getByRole('region', { name: 'Today' }).getByRole('button', { name: /^Mark read/ }), before = await read.count();
  expect(before).toBeGreaterThan(0);
  await read.first().click();
  await expect(read).toHaveCount(before - 1);
});
