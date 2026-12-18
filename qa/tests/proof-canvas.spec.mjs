import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, ready, inspect, assets, newProof, blocks, saveState, addFiles, publish } from './helpers.mjs';

const kinds = page => blocks(page).evaluateAll(all => all.map(block => block.dataset.block));
const accessible = async page => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([]);

test('one proof, start to finish: the same order on the canvas, the owner page, Explore and the public page', async ({ page }) => {
  test.setTimeout(240000);
  await login(page, 5002, 'builder1@demo.test');
  const created = [];
  page.on('request', request => { if (request.method() === 'POST' && /\/proofs$/.test(request.url())) created.push(request.url()); });
  await page.goto('http://localhost:5002/user/proofs/new');
  await ready(page);
  await page.waitForTimeout(3000);
  expect(created, 'opening the page must not create a draft').toEqual([]);
  await accessible(page);

  const title = 'QA canvas proof ' + Date.now();
  await newProof(page, title, 'Everything on one page, in the order it is read.');
  await page.getByLabel('Upload proof files').setInputFiles(assets);
  await page.getByRole('button', { name: 'Text', exact: true }).first().click();
  await page.getByLabel('Text', { exact: true }).fill('I tested three directions and kept the clearest one.');
  await page.getByRole('button', { name: 'Link', exact: true }).first().click();
  await page.getByLabel('Link', { exact: true }).fill('http://example.com');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Use a full address that starts with https://').first()).toBeVisible();
  await page.getByLabel('Link', { exact: true }).fill('https://example.com/demo');
  await page.keyboard.press('Enter');
  await expect.poll(() => kinds(page)).toEqual(['grid', 'text', 'link']);

  // The keyboard moves a block and stays with it.
  await page.getByRole('button', { name: /^Move up: Text/ }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => kinds(page)).toEqual(['text', 'grid', 'link']);
  await expect(page.getByRole('button', { name: /^Move down: Text/ })).toBeFocused();

  // A block removed by mistake comes back, with its files, even after a save.
  await page.getByRole('button', { name: /^Remove: Grid/ }).click();
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => kinds(page)).toEqual(['text', 'grid', 'link']);
  await expect(saveState(page)).toHaveText('Draft saved');
  expect(created).toHaveLength(1);
  await expect(page.getByRole('switch', { name: 'Gap between images' })).not.toBeChecked();

  // A refresh reopens the same draft.
  await page.reload();
  await ready(page);
  await expect.poll(() => kinds(page)).toEqual(['text', 'grid', 'link']);
  await accessible(page);
  await inspect(page, 'proof-canvas', 390);
  await inspect(page, 'proof-canvas', 1440);

  const id = await publish(page, { cover: 2 });
  const order = target => target.locator('.proof-blocks > *:not(dialog)').evaluateAll(all => all.map(el => (el.querySelectorAll('img').length > 1 ? 'grid' : /example\.com/.test(el.textContent) ? 'link' : 'text')));
  await expect.poll(() => order(page)).toEqual(['text', 'grid', 'link']);
  await accessible(page);

  const slug = (await page.getByRole('link', { name: 'Public page' }).getAttribute('href')).split('/').at(-1);
  // Builders see their own published work in both feeds, beside everyone else's.
  for (const feed of ['dashboard', 'explore']) {
    await page.goto('http://localhost:5002/user/' + feed);
    await expect(page.getByTestId('explore-card').filter({ hasText: title })).toHaveCount(1);
  }
  await page.goto('http://localhost:5002/user/explore/' + slug);
  await expect.poll(() => order(page)).toEqual(['text', 'grid', 'link']);
  await page.goto('http://localhost:5001/proofs/' + slug);
  await expect.poll(() => order(page)).toEqual(['text', 'grid', 'link']);
  // Images touch unless the builder asks for a gap.
  const space = () => page.locator('.proof-blocks [data-images] button').evaluateAll(([a, b]) => Math.round(b.getBoundingClientRect().left - a.getBoundingClientRect().right));
  expect(await space()).toBe(0);
  await accessible(page);

  // A live page changes only on Update: not while typing, and not when a new file uploads.
  await page.goto('http://localhost:5002/user/proofs/' + id + '?edit=1');
  await ready(page);
  await page.getByLabel('Project title').fill(title + ' revised');
  await addFiles(page, 'Image', assets[0]);
  await expect.poll(() => kinds(page)).toEqual(['text', 'grid', 'link', 'image']);
  await expect(saveState(page)).toHaveText('Changes not on the live page yet');
  const live = async () => (await (await page.request.get('http://localhost:4000/api/v1/public/proofs/' + slug)).json()).data;
  let shown = await live();
  expect([shown.title, shown.contentBlocks.length, shown.files.length]).toEqual([title, 3, 2]);
  await page.getByRole('switch', { name: 'Gap between images' }).click();
  await page.getByRole('button', { name: 'Update the live page' }).click();
  await expect(saveState(page)).toHaveText('Live page is up to date');
  shown = await live();
  expect([shown.title, shown.contentBlocks.length, shown.files.length]).toEqual([title + ' revised', 4, 3]);
  await page.goto('http://localhost:5001/proofs/' + slug);
  await expect.poll(space).toBe(12);
});
