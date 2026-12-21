import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {login,inspect,uid} from './helpers.mjs';

test('reference profile and case-study layouts retain real data, keyboard gallery and direct navigation',async({page,context})=>{
  test.setTimeout(180000);await context.grantPermissions(['clipboard-read','clipboard-write']);
  await login(page,5005,'orbit-commerce-owner@demo.test');
  const profile='/company/builders/'+uid(1,1),proof=profile+'/proofs/'+uid(6,1);
  await page.goto('http://localhost:5005'+profile);await expect(page.getByRole('heading',{name:'Daniel Okafor',exact:true})).toBeVisible();await expect(page.locator('.portfolio-project-card')).toHaveCount(2);
  for(const width of [1536,900,390,360])await inspect(page,'redesign-profile',width);
  expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa']).analyze()).violations).toEqual([]);
  await page.getByRole('link',{name:'Open Accessible checkout redesign',exact:true}).click();await expect(page).toHaveURL('http://localhost:5005'+proof);await expect(page.getByRole('heading',{name:'Accessible checkout redesign',exact:true})).toBeVisible();await expect(page.getByRole('heading',{name:'Overview',exact:true})).toBeVisible();await expect(page.getByRole('heading',{name:'Results',exact:true})).toBeVisible();await expect(page.getByRole('complementary',{name:'About this proof'})).toContainText('Figma');await expect(page.getByRole('navigation',{name:'Proof actions'}).getByRole('button',{name:'Share',exact:true})).toBeVisible();
  for(const width of [1536,900,390,360])await inspect(page,'redesign-proof',width);
  expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa']).analyze()).violations).toEqual([]);
  await page.getByRole('button',{name:'Share',exact:true}).click();await expect(page.getByText('Link copied')).toBeVisible();expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe('http://localhost:5005'+proof);
  await page.getByRole('button',{name:/Open image 1/}).click();await page.keyboard.press('ArrowRight');await expect(page.locator('.media-lightbox-head')).toContainText('2 / 2');await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:/Open image 1/})).toBeFocused();
  await page.reload();await expect(page.getByRole('heading',{name:'Accessible checkout redesign',exact:true})).toBeVisible();await page.getByRole('link',{name:'Back to profile'}).click();await page.getByRole('button',{name:'About',exact:true}).click();await expect(page.getByRole('heading',{name:'Experience',exact:true})).toBeVisible();await page.getByRole('button',{name:'Featured',exact:true}).click();await expect(page.getByRole('heading',{name:'No featured work yet'})).toBeVisible();
});

test('new proof route preserves snapshot context and rejects unrelated or unavailable proofs',async({page})=>{
  test.setTimeout(120000);await login(page,5005,'orbit-commerce-owner@demo.test');
  const profile='/company/builders/'+uid(1,0)+'?applicationId='+uid(16,0);
  await page.goto('http://localhost:5005'+profile);await page.locator('.shared-work').getByRole('link',{name:'Open Commerce analytics workspace'}).click();await expect(page).toHaveURL(/snapshot=1/);await expect(page.locator('.proof-snapshot-notice')).toContainText('Submitted proof snapshot');await expect(page.getByRole('heading',{name:'Commerce analytics workspace',exact:true})).toBeVisible();await inspect(page,'redesign-submitted-proof',390);await page.getByRole('link',{name:'Back to profile'}).click();await expect(page).toHaveURL('http://localhost:5005'+profile);
  await page.goto('http://localhost:5005/company/builders/'+uid(1,0)+'/proofs/'+uid(6,1));await expect(page.getByRole('heading',{name:'Proof unavailable'})).toBeVisible();
  await page.goto('http://localhost:5005/company/builders/'+uid(1,24)+'/proofs/'+uid(6,24));await expect(page.locator('.proof-showcase h1')).toBeVisible();await expect(page.getByRole('link',{name:/View on portfolio/})).toHaveCount(0);
  await login(page,5005,'orbit-commerce-viewer@demo.test');await page.goto('http://localhost:5005/company/builders/'+uid(1,1)+'/proofs/'+uid(6,1));await expect(page.getByRole('heading',{name:'Accessible checkout redesign',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Message',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:/Save talent|Saved talent/})).toHaveCount(0);
});
