import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { login, ready, uid } from './helpers.mjs';

// Job, candidate review, office and notification pages in the "Work First" design.
// Spec: docs/superpowers/specs/2026-12-22-plain-pages-redesign-design.md
const APP = 'http://localhost:5005/company/', OWNER = 'orbit-commerce-owner@demo.test', JOB = uid(15, 0);
const container = process.env.QA_CONTAINER ?? 'buildproof-qa-20261007';
const sql = query => execFileSync('docker', ['exec', container, 'psql', '-U', 'build_proof', '-d', 'build_proof_demo', '-At', '-c', query], { encoding: 'utf8' }).trim();
const open = async (page, path) => { await page.goto(APP + path); await page.waitForLoadState('networkidle'); await ready(page); };
const work = page => page.getByTestId('candidate-work'), rows = page => page.getByTestId('candidate-row');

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
  const count = await rows(page).count();
  expect(count).toBeGreaterThan(1);
  await expect(page.getByRole('status').filter({ hasText: `Showing 1–${count} of ${count} candidates` })).toBeVisible();
  const second = await rows(page).nth(1).locator('strong').innerText();
  await rows(page).first().getByRole('link', { name: /^View Profile/ }).click();
  const panel = page.getByRole('complementary', { name: 'Candidate and decision' });
  await expect(panel).toBeVisible();
  await expect(page.getByRole('button', { name: /^Look closer: / }).locator('img')).toBeVisible();
  await expect(page.getByText(`1 of ${count}`)).toBeVisible();
  await page.getByRole('link', { name: 'Next candidate' }).click();
  await expect(page.getByText(`2 of ${count}`)).toBeVisible();
  await expect(panel.getByRole('heading', { level: 1 })).toHaveText(second.trim());
  await page.goBack(); await page.goBack();
  await expect(rows(page)).toHaveCount(count);
});

test('manage applications: a stage shows only the roles with candidates in it, and a click opens the role', async ({ page }) => {
  await login(page, 5005, OWNER);
  await open(page, 'applications');
  await expect(page.getByRole('heading', { level: 1, name: 'Manage Applications' })).toBeVisible();
  const cards = page.locator('.position-card'), boxes = page.getByRole('group', { name: 'Show roles by stage' }), all = await cards.count();
  // The five boxes and the cards count the same people.
  for (const label of ['Applied', 'Under Review', 'Shortlisted', 'Interview', 'Result']) {
    const box = boxes.getByRole('button', { name: new RegExp('^' + label) }), total = Number(await box.locator('b').innerText());
    await box.click();
    await expect(box).toHaveAttribute('aria-pressed', 'true');
    const each = await cards.locator('.mp-stages li').filter({ hasText: label }).locator('strong').allInnerTexts();
    expect(each.every(n => Number(n) > 0)).toBe(true);
    expect(each.reduce((sum, n) => sum + Number(n), 0)).toBe(total);
    await box.click();
    await expect(cards).toHaveCount(all);
  }
  await cards.filter({ hasText: 'Frontend engineer' }).first().getByRole('link', { name: /^View Applications/ }).click();
  await expect(page).toHaveURL(/\/company\/applications\?job=/);
  await expect(page.getByRole('table', { name: 'Candidates for Frontend engineer' })).toBeVisible();
});

test('status popup: the company schedules an interview, and the builder sees the time, link and instructions', async ({ page }) => {
  const id = uid(16, 0), before = sql(`SELECT stage FROM applications WHERE id = '${id}'`), started = sql('SELECT now()');
  // Nothing planned at first, so the popup schedules a new interview.
  const planned = sql(`UPDATE interview_schedules SET status = 'CANCELLED' WHERE "applicationId" = '${id}' AND status IN ('SCHEDULED', 'RESCHEDULED') RETURNING id || '=' || status`);
  sql(`UPDATE applications SET stage = 'SHORTLISTED' WHERE id = '${id}'`);
  try {
    await login(page, 5005, OWNER);
    await open(page, 'applications?job=' + JOB);
    const row = rows(page).filter({ hasText: 'Aisha Patel' }), popup = page.getByRole('dialog', { name: 'Update Application Status' }), save = popup.getByRole('button', { name: 'Update Status' });
    await row.getByRole('button', { name: 'Actions for Aisha Patel' }).click();
    await row.getByRole('button', { name: 'Update status' }).click();
    await expect(save).toBeDisabled();
    await expect(popup.getByRole('radio', { name: /^Hired/ })).toBeDisabled();
    await popup.getByText('Schedule an interview.').click();
    await save.click();
    await expect(popup.getByRole('alert')).toContainText('Choose a date and a time.');
    const day = new Date(Date.now() + 2 * 864e5), two = n => String(n).padStart(2, '0');
    await popup.getByLabel(/^Interview Date/).fill(`${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`);
    await popup.getByLabel(/^Interview Time/).fill('10:00');
    await popup.getByLabel(/^Google Meet Link/).fill('https://meet.google.com/xyz-abcd-efg');
    await popup.getByLabel(/^Notes/).fill('Please show two projects.');
    await save.click();
    await expect(popup).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'Aisha Patel: Interview scheduled.' })).toBeVisible();
    await expect(row).toContainText('Interview');

    await login(page, 5002, 'builder1@demo.test');
    await page.goto('http://localhost:5002/user/applications'); await ready(page);
    await page.getByTestId('application-card').filter({ hasText: 'Orbit Commerce' }).first().getByRole('button', { name: /^Show the timeline/ }).click();
    const timeline = page.getByTestId('application-timeline');
    for (const text of ['Interview Scheduled', '10:00', '10:30', 'Google Meet', 'Please show two projects.']) await expect(timeline).toContainText(text);
    await expect(timeline.getByRole('link', { name: /^Open meeting link/ })).toHaveAttribute('href', 'https://meet.google.com/xyz-abcd-efg');
  } finally {
    sql(`DELETE FROM interview_schedules WHERE "applicationId" = '${id}' AND "createdAt" >= '${started}'`);
    sql(`DELETE FROM application_stage_events WHERE "applicationId" = '${id}' AND "createdAt" >= '${started}'`);
    for (const line of planned.split('\n').filter(l => l.includes('='))) sql(`UPDATE interview_schedules SET status = 'SCHEDULED' WHERE id = '${line.split('=')[0]}'`);
    sql(`UPDATE applications SET stage = '${before}' WHERE id = '${id}'`);
  }
});

test('review: moving back needs a reason, and the new stage shows in the list', async ({ page }) => {
  const before = sql(`SELECT stage FROM applications WHERE id = '${uid(16, 0)}'`);
  sql(`UPDATE applications SET stage = 'UNDER_REVIEW' WHERE id = '${uid(16, 0)}'`);
  try {
    await login(page, 5005, OWNER);
    await open(page, `applications?job=${JOB}&candidate=${uid(16, 0)}`);
    const popup = page.getByRole('dialog', { name: 'Update Application Status' }), save = popup.getByRole('button', { name: 'Update Status' });
    const change = async (choice, reason) => {
      await page.getByRole('button', { name: 'Update status', exact: true }).click();
      await popup.getByText(choice, { exact: true }).click();
      if (reason) { await save.click(); await expect(popup.getByRole('alert')).toContainText('Say why'); await popup.getByLabel(/^Private reason/).fill(reason); }
      await save.click();
    };
    await change('Shortlisted');
    await expect(page.getByRole('status').filter({ hasText: 'Status changed to Shortlisted.' })).toBeVisible();
    await change('Under Review', 'Needs one more look.');
    await expect(page.getByRole('status').filter({ hasText: 'Status changed to Under Review.' })).toBeVisible();
    await change('Shortlisted');
    await expect(page.getByRole('status').filter({ hasText: 'Status changed to Shortlisted.' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Application progress' }).locator('[aria-current=step]')).toHaveText('Shortlist');
    await page.getByRole('navigation', { name: 'Candidates' }).getByRole('link', { name: 'Frontend engineer' }).click();
    await expect(rows(page).filter({ hasText: 'Aisha Patel' })).toContainText('Shortlisted');
  } finally { sql(`UPDATE applications SET stage = '${before}' WHERE id = '${uid(16, 0)}'`); }
});

test('a viewer sees the work but no decisions or private notes box', async ({ page }) => {
  await login(page, 5005, 'orbit-commerce-viewer@demo.test');
  await open(page, `applications?job=${JOB}&candidate=${uid(16, 0)}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Aisha Patel' })).toBeVisible();
  for (const name of ['Update status', 'Save notes']) await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  await open(page, 'applications?job=' + JOB);
  await page.getByRole('button', { name: 'Actions for Aisha Patel' }).click();
  await expect(page.getByRole('link', { name: 'View portfolio' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Update status' })).toHaveCount(0);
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
