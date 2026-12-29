import { test, expect } from '@playwright/test';
import { login,ready } from './helpers.mjs';
test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
const builder='http://localhost:5002/user/';
const open=async(page,url)=>{await page.goto(url);await ready(page);};
const box=locator=>locator.boundingBox();

test('Home keeps shortcuts and categories on one swipeable line each',async({page})=>{
  await login(page,5002,'builder1@demo.test');await open(page,builder+'dashboard');
  for(const row of await page.locator('.swipe-row').all()){
    const tops=await row.evaluate(el=>[...el.children].map(c=>Math.round(c.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);expect(await row.evaluate(el=>getComputedStyle(el).overflowX)).toBe('auto');
  }
  // The first proofs are on the first screen, which is the point of the page.
  expect((await box(page.locator('.proof-grid'))).y).toBeLessThan(700);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
});
test('opportunities keep their filters behind one button',async({page})=>{
  await login(page,5002,'builder1@demo.test');await open(page,builder+'opportunities');
  await expect(page.getByRole('combobox',{name:'Work mode'})).toBeHidden();
  await page.getByRole('button',{name:'Filters'}).click();
  const panel=page.getByRole('dialog',{name:'Filter opportunities'});await expect(panel).toBeVisible();
  const asked=page.waitForRequest(r=>r.url().includes('city=Mumbai'));
  await panel.getByLabel('Location').fill('Mumbai');await asked;
  await panel.getByRole('button',{name:'Show opportunities'}).click();await expect(panel).toBeHidden();
  await expect(page.getByRole('button',{name:'Filters, 1 in use'})).toBeVisible();
  const tiles=await page.getByRole('group',{name:'Opportunity categories'}).getByRole('button').evaluateAll(all=>all.map(e=>Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tiles).size).toBe(1);
});
test('buttons follow what they belong to',async({page})=>{
  await login(page,5002,'builder1@demo.test');await open(page,builder+'proofs');
  const hero=page.getByTestId('page-hero'),text=await box(hero.locator('p').first()),create=await box(hero.getByRole('link',{name:/Create proof/}));
  expect(create.y).toBeGreaterThanOrEqual(text.y+text.height);
  await open(page,builder+'settings');
  const save=page.getByRole('button',{name:'Save changes'});await expect(save).toHaveCount(1);
  expect((await box(save)).y).toBeGreaterThan((await box(page.getByRole('textbox',{name:'Phone number'}))).y);
  await expect(page.getByRole('button',{name:'Update password'})).toHaveCount(1);
});
test('the round buttons share one row on a proof',async({page})=>{
  for(const width of [390,360]){
    await page.setViewportSize({width,height:844});await open(page,'http://localhost:5001/proofs/demo-project-1');
    const tops=await page.getByRole('navigation',{name:'Proof actions'}).evaluate(el=>[...el.children].filter(c=>c.getBoundingClientRect().height>0).map(c=>Math.round(c.getBoundingClientRect().top)));
    expect(tops.length).toBeGreaterThan(3);expect(new Set(tops).size).toBe(1);
    const labels=await page.getByRole('navigation',{name:'Proof actions'}).evaluate(el=>[...el.children].filter(c=>c.getBoundingClientRect().height>0).map(c=>Math.round(c.lastElementChild.getBoundingClientRect().top)));expect(new Set(labels).size).toBe(1);
  }
});
for(const [app,port,email] of [['builder',5002,'builder1@demo.test'],['company',5005,'orbit-commerce-owner@demo.test']])test('a session that cannot be checked explains itself and comes back in the '+app+' app',async({page})=>{
  await login(page,port,email);
  let blocked=true;await page.route('**/auth/refresh',route=>blocked?route.fulfill({status:429,contentType:'application/json',headers:{'access-control-allow-origin':'http://localhost:'+port,'access-control-allow-credentials':'true'},body:'{"error":{"code":"RATE_LIMITED","message":"Too many requests"}}'}):route.continue());
  await page.reload();
  await expect(page.getByRole('heading',{name:/couldn’t open your account just now/})).toBeVisible();
  await expect(page.getByText(/Trying again in \d+ seconds?/)).toBeVisible();
  blocked=false;
  // Nobody presses anything: the page comes back by itself.
  await expect(page.getByRole('heading',{name:/couldn’t open your account just now/})).toBeHidden({timeout:30000});await ready(page);
});
test('text boxes do not zoom, placeholders fit and buttons are big enough to tap',async({page})=>{
  test.setTimeout(240000);
  const look=()=>page.evaluate(()=>{
    const seen=e=>{const b=e.getBoundingClientRect();return b.width>1&&b.height>1&&getComputedStyle(e).visibility!=='hidden'&&!e.closest('[aria-hidden=true],[inert]');},pen=document.createElement('canvas').getContext('2d');
    const boxes=[...document.querySelectorAll('input,select,textarea')].filter(seen).filter(e=>!/checkbox|radio|file|range|color/.test(e.type));
    return{small:boxes.filter(e=>parseFloat(getComputedStyle(e).fontSize)<16).map(e=>e.outerHTML.slice(0,90)),
      cut:boxes.filter(e=>{if(!e.placeholder||e.tagName!=='INPUT')return false;const s=getComputedStyle(e);pen.font=s.fontWeight+' '+s.fontSize+' '+s.fontFamily;return pen.measureText(e.placeholder).width>e.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight)+1;}).map(e=>e.placeholder),
      short:[...document.querySelectorAll('.astryx-button,.btn,.chat-tabs button,.explore-chips button,.site-footer a,.talent-save,.talent-actions .icon-button,.job-menu-button,.profile-tabs button')].filter(seen).filter(e=>e.getBoundingClientRect().height<43.5).map(e=>(e.getAttribute('aria-label')||e.textContent).trim().slice(0,30)+' '+e.getBoundingClientRect().height)};
  });
  const check=async urls=>{for(const url of urls){await open(page,url);const r=await look();expect(r,url).toEqual({small:[],cut:[],short:[]});}};
  await check(['/','/proofs','/contact','/builders/aisha-patel'].map(r=>'http://localhost:5001'+r));
  await login(page,5002,'builder1@demo.test');await check(['dashboard','proofs','explore','opportunities','applications','bookmarks','messages','settings'].map(r=>builder+r));
  await login(page,5005,'orbit-commerce-owner@demo.test');await check(['dashboard','talent','saved-talent','opportunities','applications','challenges/new','messages','settings'].map(r=>'http://localhost:5005/company/'+r));
});
test('company forms show every step, and the saved talent tools fit',async({page})=>{
  test.setTimeout(120000);const company='http://localhost:5005/company/';await login(page,5005,'orbit-commerce-owner@demo.test');
  for(const width of [360,390])for(const route of ['opportunities/new','challenges/new']){
    await page.setViewportSize({width,height:844});await open(page,company+route);
    const steps=page.getByRole('navigation',{name:'Form progress'}).getByRole('button');await expect(steps).toHaveCount(4);
    // Every step is inside the bar, with its whole name.
    expect(await steps.evaluateAll(all=>all.filter(b=>{const box=b.getBoundingClientRect(),bar=b.parentElement.getBoundingClientRect(),name=b.querySelector('strong');return box.right>bar.right+1||name.scrollWidth>b.clientWidth;}).map(b=>b.textContent)),route+' '+width).toEqual([]);
  }
  await page.setViewportSize({width:390,height:844});await open(page,company+'saved-talent');
  const tops=await Promise.all(['Export','Remove'].map(async name=>(await page.getByRole('button',{name,exact:true}).boundingBox()).y));expect(tops[0]).toBe(tops[1]);
});
test('fact tiles leave no gap at the end',async({page})=>{
  await login(page,5002,'builder1@demo.test');await open(page,builder+'opportunities/fieldnote-finance/demo-role-10');
  const wide=await page.getByRole('list',{name:'About this role'}).evaluate(el=>{const last=el.lastElementChild.getBoundingClientRect(),all=el.getBoundingClientRect(),inner=parseFloat(getComputedStyle(el).paddingRight);return Math.abs(last.right-(all.right-inner));});
  expect(wide).toBeLessThan(2);
});
test('a phone in dark mode still shows the light pages, menu included',async({page})=>{
  // The library's stylesheet says pages support dark mode; ours are light only. A native dialog took
  // the browser's dark text colour from that, so the company name was white on white in the menu.
  await page.emulateMedia({colorScheme:'dark'});
  await login(page,5005,'orbit-commerce-owner@demo.test');await open(page,'http://localhost:5005/company/dashboard');
  await page.getByRole('button',{name:'Open navigation'}).click();
  const name=page.getByRole('dialog',{name:'Navigation'}).locator('.company-switcher strong');await expect(name).toBeVisible();
  await expect(name).toHaveCSS('color','rgb(17, 24, 39)');
  for(const url of ['http://localhost:5005/company/dashboard','http://localhost:5002/login','http://localhost:5001/']){
    await page.goto(url);await expect(page.locator('html'),url).toHaveCSS('color-scheme','light');
  }
});
