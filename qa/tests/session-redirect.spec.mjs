import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { login, password } from './helpers.mjs';

const DAY = 86_400;
const container = process.env.QA_CONTAINER ?? 'buildproof-qa-20261007';
const sql = query => execFileSync('docker', ['exec', container, 'psql', '-U', 'build_proof', '-d', 'build_proof_demo', '-At', '-c', query], { encoding: 'utf8' }).trim();
const cookie = async (page, name) => (await page.context().cookies()).find(c => c.name === name);
const api = 'http://localhost:4000/api/v1';

test('a signed-in builder is sent from every entry page to the builder dashboard', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');

  // The role hint is readable by the apps; the refresh token is not.
  const hint = await cookie(page, 'btp_role');
  const refresh = await cookie(page, 'refreshToken');
  expect(hint?.value).toBe('user');
  expect(hint?.httpOnly).toBe(false);
  expect(refresh?.httpOnly).toBe(true);
  // Both live for 30 days, so people stay signed in until they log out or go 30 days unused.
  const now = Date.now() / 1000;
  for (const c of [hint, refresh]) {
    expect(c.expires - now).toBeGreaterThan(29 * DAY);
    expect(c.expires - now).toBeLessThan(31 * DAY);
  }

  for (const entry of ['http://localhost:5001/', 'http://localhost:5001/login', 'http://localhost:5002/login']) {
    await page.goto(entry);
    await expect(page, entry).toHaveURL('http://localhost:5002/user/dashboard');
  }
  // The signup page resumes the session and skips ahead for someone who finished onboarding.
  await page.goto('http://localhost:5001/signup');
  await expect(page).toHaveURL('http://localhost:5002/user/dashboard', { timeout: 20000 });
});

test('a signed-in company user lands on the company dashboard, even from the builder login', async ({ page }) => {
  await login(page, 5005, 'orbit-commerce-owner@demo.test');
  expect((await cookie(page, 'btp_role'))?.value).toBe('company');
  for (const entry of ['http://localhost:5001/', 'http://localhost:5001/login', 'http://localhost:5005/login', 'http://localhost:5002/login']) {
    await page.goto(entry);
    await expect(page, entry).toHaveURL('http://localhost:5005/company/dashboard');
  }
});

test('a signed-in builder can get from the company login to a company account', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await page.goto('http://localhost:5005/login');
  await expect(page.getByRole('heading', { name: 'signed in as a builder' })).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole('link', { name: 'Go to my builder workspace' })).toHaveAttribute('href', 'http://localhost:5002/user/dashboard');
  await page.getByRole('button', { name: 'Sign in with a company account' }).click();
  await expect(page).toHaveURL('http://localhost:5005/login');
  await expect(page.getByTestId('login-email')).toBeVisible();
});

test('a return target on the login page is left alone for the page to honour', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await page.goto('http://localhost:5002/login?next=/user/proofs');
  await expect(page).toHaveURL('http://localhost:5002/user/proofs');
});

test('after logout the public site is shown again and the hint is gone', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  const out = await page.context().request.post(`${api}/auth/logout`, { headers: { Origin: 'http://localhost:5002' } });
  expect(out.status()).toBe(204);
  expect(await cookie(page, 'btp_role')).toBeUndefined();
  expect(await cookie(page, 'refreshToken')).toBeUndefined();
  await page.goto('http://localhost:5001/');
  await expect(page).toHaveURL('http://localhost:5001/');
  await expect(page.getByRole('link', { name: /sign in/i }).first()).toBeVisible();
  await page.goto('http://localhost:5002/login');
  await expect(page).toHaveURL('http://localhost:5002/login');
  await expect(page.getByTestId('login-email')).toBeVisible();
});

test('a stale hint cannot trap anyone: the dashboard drops it and shows the login form', async ({ page, context }) => {
  await context.addCookies([{ name: 'btp_role', value: 'user', domain: 'localhost', path: '/' }]);
  await page.goto('http://localhost:5002/login');
  // Sent to the dashboard on the strength of the hint, which has no session behind it...
  await expect(page.getByTestId('login-email')).toBeVisible({ timeout: 20000 });
  // ...so the API's failed refresh clears the hint and the next visit to the public site is normal.
  await expect.poll(async () => (await cookie(page, 'btp_role'))?.value, { timeout: 15000 }).toBeUndefined();
  await page.goto('http://localhost:5001/');
  await expect(page).toHaveURL('http://localhost:5001/');
});

test('the public header offers the dashboard to someone who is signed in', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await page.goto('http://localhost:5001/proofs');
  await expect(page.getByRole('link', { name: /go to dashboard/i }).first()).toHaveAttribute('href', 'http://localhost:5002/user/dashboard');
  await expect(page.getByRole('link', { name: /^sign in$/i })).toHaveCount(0);
});

test('activity extends the session: a refresh pushes its expiry a full 30 days out', async ({ request }) => {
  const login = await request.post(`${api}/auth/login`, { data: { email: 'builder2@demo.test', password }, headers: { Origin: 'http://localhost:5002' } });
  expect(login.status()).toBe(200);
  const userId = (await login.json()).data.user.id;
  // Pretend the session is nearly at the end of the 30 days it was given at sign-in.
  sql(`UPDATE auth_sessions SET "expiresAt" = now() + interval '1 day' WHERE "userId" = '${userId}' AND "revokedAt" IS NULL`);
  const nearlyOver = Number(sql(`SELECT extract(epoch FROM max("expiresAt") - now()) FROM auth_sessions WHERE "userId" = '${userId}' AND "revokedAt" IS NULL`));
  expect(nearlyOver).toBeLessThan(2 * DAY);

  const refreshed = await request.post(`${api}/auth/refresh`, { data: {}, headers: { Origin: 'http://localhost:5002' } });
  expect(refreshed.status()).toBe(200);
  const extended = Number(sql(`SELECT extract(epoch FROM max("expiresAt") - now()) FROM auth_sessions WHERE "userId" = '${userId}' AND "revokedAt" IS NULL`));
  expect(extended).toBeGreaterThan(29 * DAY);
  expect(extended).toBeLessThan(31 * DAY);
});
test('someone on the company setup page can sign out',async({page})=>{
  await page.setViewportSize({width:390,height:844});await login(page,5005,'orbit-commerce-owner@demo.test');
  // Show the page a new account gets: setup not finished, no company yet and none remembered.
  await page.evaluate(()=>{localStorage.clear();sessionStorage.clear();});
  await page.route('**/api/v1/auth/me',async route=>{if(route.request().method()!=='GET')return route.continue();const response=await route.fetch(),body=await response.json();await route.fulfill({response,json:{...body,data:{...body.data,onboardingCompletedAt:null}}});});
  await page.route(/\/api\/v1\/companies(\?|$)/,async route=>{if(route.request().method()!=='GET')return route.continue();const response=await route.fetch(),body=await response.json();await route.fulfill({response,json:{...body,data:[]}});});
  await page.goto('http://localhost:5005/company/dashboard');
  await expect(page.getByRole('heading',{name:'Set up your company'})).toBeVisible();
  const out=page.getByRole('button',{name:'Sign out'});expect((await out.boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({path:'test-results/setup-390.png'});
  await out.click();await expect(page).toHaveURL('http://localhost:5001/login');
  await page.unrouteAll();await page.goto('http://localhost:5005/company/dashboard');
  await expect(page.getByRole('heading',{name:'Sign in to Company Portal'})).toBeVisible();
});
