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
  await expect(page.getByText('Use a website address, such as https://yourname.com').first()).toBeVisible();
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
  await expect(page.getByRole('switch', { name: 'Gap between items' })).not.toBeChecked();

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
  // Items touch unless the builder asks for a gap, across a grid and down the page.
  const space = () => page.locator('.proof-blocks').evaluate(el => { const box = e => e.getBoundingClientRect(), [a, b] = [...el.querySelectorAll('[data-image]')].map(box), [c, d] = [...el.children].map(box); return [b.left - a.right, d.top - c.bottom].map(Math.round); });
  expect(await space()).toEqual([0, 0]);
  // Nothing is cropped: every image is shown in its own shape.
  const cropped = await page.locator('.proof-blocks img').evaluateAll(all => all.filter(i => Math.abs(i.clientWidth / i.clientHeight / (i.naturalWidth / i.naturalHeight) - 1) > 0.02).length);
  expect(cropped).toBe(0);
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
  await page.getByRole('switch', { name: 'Gap between items' }).click();
  await page.getByRole('button', { name: 'Update the live page' }).click();
  await expect(saveState(page)).toHaveText('Live page is up to date');
  shown = await live();
  expect([shown.title, shown.contentBlocks.length, shown.files.length]).toEqual([title + ' revised', 4, 3]);
  await page.goto('http://localhost:5001/proofs/' + slug);
  await expect.poll(space).toEqual([12, 12]);
});

test('a proof publishes with only its work and a skill', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  await page.goto('http://localhost:5002/user/proofs/new');
  await ready(page);
  await page.getByLabel('Upload proof files').setInputFiles(assets[0]);
  await expect(saveState(page)).toHaveText('Draft saved', { timeout: 30000 });
  await page.getByRole('button', { name: 'Open the publish panel' }).click();
  const go = page.getByRole('button', { name: 'Publish proof', exact: true });
  await expect(go).toBeDisabled();
  await page.getByRole('group', { name: 'Who can see this proof?' }).getByText('Private', { exact: true }).click();
  // Without a category the suggestions are only the first of every skill, so search for one.
  await page.getByRole('combobox', { name: 'Add skill' }).fill('TypeScript');
  await page.getByRole('option', { name: 'TypeScript', exact: true }).click();
  await go.click();
  await expect(page).toHaveURL(/\/user\/proofs\/[a-f0-9-]+$/);
  await expect(page.locator('.proof-showcase h1')).toHaveText('Untitled proof');
});

test('cover: upload one without any image in the proof, replace it, and it shows on cards but never on the page', async ({ page }) => {
  await login(page, 5002, 'builder1@demo.test');
  const title = 'Cover check ' + Date.now();
  await newProof(page, title, 'A proof with words only and its own cover.');
  await page.getByRole('group', { name: 'Add to your proof' }).getByRole('button', { name: 'Text', exact: true }).first().click();
  await page.keyboard.type('The work itself is this paragraph.');
  await page.getByRole('button', { name: 'Open the publish panel' }).click();
  const panel = page.getByRole('dialog', { name: 'Publish your proof' }), cover = panel.getByRole('img', { name: 'Your cover' });
  const upload = async (name, file) => { const chooser = page.waitForEvent('filechooser'); await panel.getByRole('button', { name, exact: true }).click(); await (await chooser).setFiles(file); };
  await upload('Upload cover', assets[0]);
  await expect(cover).toBeVisible(); await expect(panel.getByRole('button', { name: 'Remove cover' })).toBeEnabled();
  expect(await cover.evaluate(img => (img.naturalWidth / img.naturalHeight).toFixed(2))).toBe('1.50');
  for (const width of [1440, 390]) await inspect(page, 'publish-cover', width);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await accessible(page);
  await expect(saveState(page)).toHaveText('Draft saved');
  await upload('Replace cover', assets[1]); await expect(panel.getByRole('button', { name: 'Remove cover' })).toBeEnabled();
  await expect(saveState(page)).toHaveText('Draft saved');
  await panel.getByRole('button', { name: 'Close' }).click();

  // The cover comes back with the draft, and is not a block.
  await page.reload(); await ready(page);
  await expect.poll(() => kinds(page)).toEqual(['text']);
  await page.getByRole('button', { name: 'Open the publish panel' }).click(); await expect(cover).toBeVisible();
  await panel.getByRole('button', { name: 'Close' }).click();
  await publish(page);
  await expect(page.locator('.proof-blocks img')).toHaveCount(0);
  await page.goto('http://localhost:5002/user/dashboard'); await ready(page);
  const card = page.getByTestId('explore-card').filter({ hasText: title });
  await expect.poll(() => card.locator('img').first().evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  await expect(card.locator('a img').first()).toHaveCSS('object-fit', 'contain');
  await card.getByRole('heading').getByRole('link').click(); await expect(page).toHaveURL(/\/user\/explore\//);
  await expect(page.getByText('The work itself is this paragraph.')).toBeVisible(); await expect(page.locator('.proof-blocks img')).toHaveCount(0);
});
