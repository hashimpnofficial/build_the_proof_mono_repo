import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { login, ready, uid } from './helpers.mjs';

// Challenge pages of both apps in the "Work First" design.
// Spec: docs/superpowers/specs/2026-12-22-plain-pages-redesign-design.md
const COMPANY = 'http://localhost:5005/company/', BUILDER = 'http://localhost:5002/user/';
const LIVE = uid(19, 2), JUDGING = uid(19, 5), RESULTS = uid(19, 6), ARCHIVED = uid(19, 7), DRAFT = uid(19, 0);
const container = process.env.QA_CONTAINER ?? 'buildproof-qa-20261007';
const sql = query => execFileSync('docker', ['exec', container, 'psql', '-U', 'build_proof', '-d', 'build_proof_demo', '-At', '-c', query], { encoding: 'utf8' }).trim();
const open = async (page, url) => { await page.goto(url); await page.waitForLoadState('networkidle'); await ready(page); };
const cards = page => page.getByTestId('submission-card');

test('company: the work leads, and one submission opens with its picture, next one and private notes', async ({ page }) => {
  const before = sql(`select id||'|'||"reviewNote" from challenge_submissions where "challengeId"='${LIVE}'`).split(/\r?\n/).map(r => r.split('|'));
  await login(page, 5005, 'paperlane-studio-owner@demo.test');
  await open(page, COMPANY + 'challenges/' + LIVE);
  await expect(page.getByRole('list', { name: 'About this challenge' })).toContainText('Submissions');
  const count = await cards(page).count();
  expect(count).toBeGreaterThan(1);
  await expect(cards(page).first().locator('img').first()).toBeVisible();
  await cards(page).first().getByRole('link', { name: /^Review / }).click();
  await expect(page).toHaveURL(/submission=/);
  const panel = page.getByRole('complementary', { name: 'Builder and decision' }), id = new URL(page.url()).searchParams.get('submission');
  await expect(page.getByText(`1 of ${count}`)).toBeVisible();
  const note = 'Private note ' + Date.now();
  try {
    await panel.getByLabel('Internal review notes').fill(note);
    await panel.getByRole('button', { name: 'Save review' }).click();
    await expect(panel.getByText('Review notes saved.')).toBeVisible();
    // The builder who sent it never gets the note.
    const email = sql(`select u.email from challenge_submissions s join users u on u.id=s."builderId" where s.id='${id}'`);
    const builder = await page.context().browser().newContext();
    try {
      const theirs = await builder.newPage(), answer = theirs.waitForResponse(r => r.url().endsWith(`/challenges/${LIVE}/submission`) && r.ok());
      await login(theirs, 5002, email);
      await theirs.goto(BUILDER + 'challenges/' + LIVE);
      const text = await (await answer).text();
      expect(text).toContain(id);
      expect(text).not.toContain(note);
      expect(text).not.toContain('reviewNote');
    } finally { await builder.close(); }
  } finally {
    for (const [row, old] of before) sql(`update challenge_submissions set "reviewNote"='${old.replaceAll("'", "''")}' where id='${row}'`);
  }
  const name = await panel.getByRole('heading', { level: 1 }).innerText();
  await page.getByRole('link', { name: 'Next submission' }).click();
  await expect(page.getByText(`2 of ${count}`)).toBeVisible();
  await expect(panel.getByRole('heading', { level: 1 })).not.toHaveText(name);
  await page.goBack(); await page.goBack();
  await expect(cards(page)).toHaveCount(count);
});

test('company: one place goes to one builder, and publishing asks first', async ({ page }) => {
  await login(page, 5005, 'fieldnote-finance-owner@demo.test');
  await open(page, COMPANY + 'challenges/' + JUDGING);
  const places = page.getByRole('combobox', { name: /^Place for / });
  await expect(places).toHaveCount(3);
  await places.nth(0).selectOption('1');
  await expect(places.nth(1).locator('option[value="1"]')).toBeDisabled();
  await page.getByRole('button', { name: 'Publish results' }).click();
  await expect(page.getByText('You cannot take this back.')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('button', { name: 'Yes, publish the results' })).toHaveCount(0);
});

test('company: saved talent can be picked for an invitation', async ({ page }) => {
  await login(page, 5005, 'paperlane-studio-owner@demo.test');
  await open(page, COMPANY + 'challenges/' + LIVE);
  await page.getByRole('button', { name: 'Invite talent' }).click();
  const drawer = page.getByRole('dialog', { name: 'Invite saved talent' });
  await expect(drawer.getByRole('checkbox').first()).toBeVisible();
  await expect(drawer.getByRole('button', { name: 'Invite', exact: true })).toBeDisabled();
  await drawer.getByRole('checkbox').first().check();
  await expect(drawer.getByRole('button', { name: 'Invite', exact: true })).toBeEnabled();
});

test('company: the start date stays the same when a draft is opened again', async ({ browser }) => {
  // India is ahead of UTC: a date read in UTC would show the day before.
  const context = await browser.newContext({ timezoneId: 'Asia/Kolkata' }), page = await context.newPage();
  const old = sql(`select "startsAt" from company_challenges where id='${DRAFT}'`);
  try {
    sql(`update company_challenges set "startsAt"='2027-03-09 18:30:00' where id='${DRAFT}'`);
    await login(page, 5005, 'orbit-commerce-owner@demo.test');
    await open(page, COMPANY + 'challenges/' + DRAFT);
    await page.getByRole('button', { name: 'Edit brief' }).click();
    await page.getByRole('button', { name: /Timeline and rewards/ }).click();
    await expect(page.getByLabel('Start date')).toHaveValue('2027-03-10');
  } finally { sql(`update company_challenges set "startsAt"='${old}' where id='${DRAFT}'`); }
  await context.close();
});

test('builder: change what you sent, see the winners, and an archived challenge says so', async ({ page }) => {
  await login(page, 5002, 'builder2@demo.test');
  await open(page, BUILDER + 'challenges/' + LIVE);
  await page.getByRole('link', { name: 'See my submission' }).click();
  await page.getByRole('button', { name: 'Change my submission' }).click();
  const note = 'My solution focuses on clear navigation. ' + Date.now(), send = page.getByRole('button', { name: 'Update submission' });
  await expect(page.getByTestId('proof-choice').first()).toBeVisible();
  await page.getByLabel(/^Note to /).fill(note);
  await expect(send).toBeDisabled();
  await page.getByRole('group', { name: 'What to hand in' }).getByRole('checkbox').first().check();
  await send.click();
  await expect(page.getByText(/Your submission has been saved/)).toBeVisible();
  await expect(page.getByText(note)).toBeVisible();
  await open(page, BUILDER + 'challenges/' + RESULTS);
  await page.getByRole('link', { name: 'See the winners' }).click();
  await expect(page.locator('#winners')).toContainText('First place');
  await expect(page.getByRole('button', { name: 'Submit to challenge' })).toHaveCount(0);
  await page.goto(BUILDER + 'challenges/' + ARCHIVED);
  await expect(page.getByRole('button', { name: 'Join challenge' })).toHaveCount(0);
});

test('company: a viewer reads the brief and is told who can see the work', async ({ page }) => {
  await login(page, 5005, 'paperlane-studio-viewer@demo.test');
  await open(page, COMPANY + 'challenges/' + LIVE);
  await expect(page.getByText('Only recruiters see the work')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'The brief' })).toBeVisible();
  for (const name of ['Extend deadline', 'Close submissions', 'Invite talent']) await expect(page.getByRole('button', { name })).toHaveCount(0);
});
