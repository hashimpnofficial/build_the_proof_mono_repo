import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, ready, inspect, uid } from './helpers.mjs';

// A builder's profile is one design: the builder, other builders, companies and anyone with the link see the same page.
const NAME = 'Daniel Okafor', ID = uid(1, 1);
const header = page => page.getByTestId('profile-header');

/** Everything a viewer reads on the page, and how it is drawn. The buttons are left out: they depend on who is looking. */
async function seen(page, address) {
  await page.goto(address); await page.waitForLoadState('networkidle'); await ready(page);
  await expect(page.getByTestId('work-card').first()).toBeVisible();
  const look = (selector, names) => page.locator(selector).first().evaluate((el, list) => { const style = getComputedStyle(el); return Object.fromEntries(list.map(name => [name, style[name]])); }, names);
  return {
    name: await page.getByRole('heading', { level: 1 }).innerText(),
    bio: await page.locator('.sp-bio').allInnerTexts(),
    facts: await page.getByRole('list', { name: 'Profile details' }).getByRole('listitem').allInnerTexts(),
    skills: await page.getByTestId('profile-skills').getByRole('listitem').allInnerTexts(),
    tabs: await page.getByRole('tab').allInnerTexts(),
    work: await page.getByTestId('work-card').locator('h2').allInnerTexts(),
    // Every piece of text with the way it is set, so one element in another font cannot hide.
    text: await page.locator('.sp-profile').evaluate(root => [...root.querySelectorAll('*')].filter(el => !el.closest('.sp-head-buttons') && [...el.childNodes].some(node => node.nodeType === 3 && node.data.trim()))
      .map(el => { const style = getComputedStyle(el); return [el.textContent.trim().slice(0, 40), style.fontFamily, style.fontSize, style.fontWeight, style.lineHeight, style.letterSpacing, style.color].join(' | '); })),
    header: await look('.sp-head', ['backgroundImage', 'color', 'paddingTop', 'gap']),
    title: await look('.sp-head h1', ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'color']),
    photo: await look('.sp-head-avatar', ['width', 'height', 'borderTopWidth', 'backgroundColor', 'color']),
    fact: await look('.sp-facts li', ['borderTopColor', 'borderTopLeftRadius', 'backgroundColor', 'fontSize']),
    skill: await look('.sp-skills li', ['fontSize', 'color', 'backgroundColor', 'paddingLeft']),
    tab: await look('.sp-tabs [aria-selected=true]', ['fontSize', 'fontWeight', 'color', 'borderBottomColor']),
    card: await look('.sp-work h2', ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'color']),
    button: await look('.sp-head-buttons .btn-secondary', ['minHeight', 'fontSize', 'fontFamily', 'borderTopColor', 'borderTopLeftRadius', 'color', 'backgroundColor']),
    columns: await page.locator('.sp-work-grid').first().evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length),
  };
}

test('a builder profile looks the same to builders, companies and anyone with the link', async ({ page }) => {
  test.setTimeout(240000);
  const builder = 'http://localhost:5002/user/builders/daniel-okafor', company = 'http://localhost:5005/company/builders/' + ID, shared = 'http://localhost:5001/builders/daniel-okafor';
  const views = { builder: {}, company: {}, shared: {} };
  for (const [viewer, address, app, email] of [['shared', shared], ['builder', builder, 5002, 'builder1@demo.test'], ['company', company, 5005, 'orbit-commerce-owner@demo.test']]) {
    if (app) await login(page, app, email);
    for (const width of [1440, 390]) { await page.setViewportSize({ width, height: 1000 }); views[viewer][width] = await seen(page, address); }
    for (const width of [1440, 768, 390]) await inspect(page, 'profile-same-' + viewer, width);
    await page.setViewportSize({ width: 1440, height: 1000 });
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`), viewer).toEqual([]);
  }
  expect(views.builder[1440].name).toBe(NAME);
  for (const width of [1440, 390]) for (const viewer of ['company', 'shared']) expect(views[viewer][width], `${viewer} at ${width}`).toEqual(views.builder[width]);
});

test('each viewer gets their own buttons', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('http://localhost:5001/builders/daniel-okafor'); await ready(page);
  await expect(header(page).getByRole('link', { name: 'Follow' })).toHaveAttribute('href', /\/user\/builders\/daniel-okafor\?follow=1$/);
  await header(page).getByRole('button', { name: 'Message' }).click();
  await expect(page.getByRole('menuitem', { name: 'Message as a company' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(header(page).getByRole('button', { name: 'Share' })).toBeVisible();
  await login(page, 5005, 'orbit-commerce-owner@demo.test');
  await page.goto('http://localhost:5005/company/builders/' + ID); await ready(page);
  const save = header(page).getByRole('button', { name: /Save talent|Saved talent/ }), wasSaved = await save.getAttribute('aria-pressed');
  await save.click(); await expect(save).toHaveAttribute('aria-pressed', wasSaved === 'true' ? 'false' : 'true');
  await save.click(); await expect(save).toHaveAttribute('aria-pressed', wasSaved);
  await expect(header(page).getByRole('button', { name: 'Message' })).toBeVisible();
});
