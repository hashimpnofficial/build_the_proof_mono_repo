import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, ready, inspect, newProof, blocks, uid } from './helpers.mjs';

// Websites inside proofs. The camera does not run here, so the API's answer about a website is filled in, and so are the websites.
const LIVE = 'https://live.site.test/', BLOCKED = 'https://blocked.site.test/', GONE = 'https://gone.site.test/';
const picture = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="5000"><rect width="100%" height="100%" fill="#cfe0ff"/><rect width="100%" height="700" fill="#0b0b45"/></svg>');
const site = (canEmbed, more = {}) => ({ status: 'READY', title: 'A portfolio', canEmbed, picture: { url: picture, width: 1280, height: 5000 }, ...more });
const SITES = { [LIVE]: site(true), [BLOCKED]: site(false), [GONE]: { status: 'FAILED', title: null, canEmbed: false, picture: null } };
const page5000 = '<!doctype html><title>Live</title><body style="margin:0;height:5000px;background:#eef"><h1>I am live</h1><button onclick="this.textContent=\'Clicked\'">Press me</button><script>try{top.location="https://elsewhere.test/"}catch{}</script>';

async function withSites(page, apiPath) {
  await page.route('https://*.site.test/**', route => route.fulfill({ contentType: 'text/html', body: page5000 }));
  if (apiPath) await page.route(apiPath, async route => {
    const response = await route.fetch(), json = await response.json();
    json.data.contentBlocks = Object.keys(SITES).map((url, index) => ({ id: 'c-' + index, type: 'link', url, site: SITES[url], ...(index ? {} : { note: 'I made this site' }) }));
    json.data.files = [];
    await route.fulfill({ response, json });
  });
}
const shown = (page, kind) => page.locator(`[data-website=${kind}]`);

test('a visitor sees the live website, a picture when it blocks that, and a link when it is gone', async ({ page }) => {
  await withSites(page, '**/api/v1/public/proofs/demo-project-2');
  await page.goto('http://localhost:5001/proofs/demo-project-2'); await ready(page);
  const live = shown(page, 'live'), frame = live.locator('iframe');
  await live.scrollIntoViewIfNeeded();
  await expect(frame).toHaveAttribute('sandbox', /allow-scripts/); await expect(frame).not.toHaveAttribute('sandbox', /top-navigation|downloads/);
  await expect(live.getByText('live.site.test')).toBeVisible();
  // The wheel scrolls the proof, not the website, until the website is asked for.
  await live.getByRole('button', { name: 'Explore this website' }).hover();
  const before = await page.evaluate(() => scrollY); await page.mouse.wheel(0, 400);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 200);
  await live.getByRole('button', { name: 'Explore this website' }).click();
  await page.frameLocator('iframe').getByRole('button', { name: 'Press me' }).click();
  await expect(page.frameLocator('iframe').getByRole('button', { name: 'Clicked' })).toBeVisible();
  await expect(page).toHaveURL(/localhost:5001\/proofs/);
  await live.getByRole('button', { name: 'Stop exploring' }).click(); await expect(live.getByRole('button', { name: 'Explore this website' })).toBeVisible();

  const blocked = shown(page, 'picture');
  const height = async () => (await blocked.boundingBox()).height;
  const short = await height();
  await blocked.getByRole('button', { name: 'Show the whole page' }).click(); await expect.poll(height).toBeGreaterThan(short + 500);
  await expect(page.getByRole('link', { name: 'Open gone.site.test in a new tab' })).toHaveAttribute('href', GONE);
  expect((await new AxeBuilder({ page }).include('.proof-blocks').withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`)).toEqual([]);
  await inspect(page, 'website-proof', 1440); await inspect(page, 'website-proof', 390);
});

test('a company sees the same websites in the proof', async ({ page }) => {
  await withSites(page, '**/api/v1/companies/*/talent/*/proofs/*');
  await login(page, 5005, 'orbit-commerce-owner@demo.test');
  await page.goto(`http://localhost:5005/company/builders/${uid(1, 1)}/proofs/${uid(6, 1)}`); await ready(page);
  await shown(page, 'live').getByRole('button', { name: 'Explore this website' }).click();
  await expect(page.frameLocator('iframe').getByRole('heading', { name: 'I am live' })).toBeVisible();
  await expect(shown(page, 'picture').getByRole('button', { name: 'Show the whole page' })).toBeVisible();
  await inspect(page, 'website-company', 1440); await inspect(page, 'website-company', 390);
});

test('the editor gets a pasted website ready, and the builder chooses how it shows', async ({ page }) => {
  let asked = 0;
  await withSites(page);
  await page.route('**/api/v1/website-previews', async route => {
    const { url, refresh } = route.request().postDataJSON();
    const waiting = { status: 'PENDING', title: null, canEmbed: false, picture: null, isWaiting: true };
    await route.fulfill({ json: { data: ++asked === 1 ? waiting : { ...(SITES[url.endsWith('/') ? url : url + '/'] ?? waiting), isWaiting: refresh } } });
  });
  await login(page, 5002, 'builder1@demo.test');
  await newProof(page, 'Website proof ' + Date.now(), 'A proof that is a website');
  const add = async address => { await page.getByRole('group', { name: 'Add to your proof' }).getByRole('button', { name: 'Link', exact: true }).filter({ visible: true }).click(); await page.getByLabel('Link', { exact: true }).fill(address); await page.keyboard.press('Enter'); };
  await add('live.site.test');
  const block = blocks(page).first();
  await expect(block.getByText('Getting the website ready')).toBeVisible();
  await expect(block.getByText('Visitors can explore the live website in your proof.')).toBeVisible();
  await block.getByRole('button', { name: 'Take a new picture' }).click();
  await expect(block.getByText('Visitors can explore the live website in your proof.')).toBeVisible();
  const saved = page.waitForRequest(request => /\/proofs(\/|$)/.test(new URL(request.url()).pathname) && ['POST', 'PATCH'].includes(request.method()) && request.postData()?.includes('"display":"link"'));
  await block.getByRole('button', { name: 'Show as link' }).click();
  await expect(block.getByText('Visitors see this as a link.')).toBeVisible();
  const sent = (await saved).postDataJSON().contentBlocks[0];
  expect(sent).toMatchObject({ type: 'link', url: 'https://live.site.test', display: 'link' }); expect(sent).not.toHaveProperty('site');
  await block.getByRole('button', { name: 'Show website' }).click();
  await add('https://blocked.site.test/'); await expect(blocks(page).nth(1).getByText(/visitors see this picture of it/)).toBeVisible();
  await add('https://gone.site.test/'); await expect(blocks(page).nth(2).getByText(/visitors see it as a link/)).toBeVisible();
  await inspect(page, 'website-editor', 1440); await inspect(page, 'website-editor', 390);
});
