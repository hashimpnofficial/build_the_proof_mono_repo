import { test, expect } from '@playwright/test';
import { login,ready,uid } from './helpers.mjs';

/** Every list of proofs shows two to a row on a phone, and nothing in a card is cut off by the screen edge. */
async function twoToARow(page,grid,label){
  await page.locator(grid).first().waitFor();
  const seen=await page.locator(grid).first().evaluate(el=>{
    const cards=[...el.children].filter(c=>c.getBoundingClientRect().height>0).map(c=>{const b=c.getBoundingClientRect();return{left:b.left,right:b.right,top:b.top,width:b.width,inner:c.scrollWidth-c.clientWidth};});
    return{columns:getComputedStyle(el).gridTemplateColumns.split(' ').length,cards,screen:document.documentElement.clientWidth};
  });
  expect(seen.columns,label+' columns').toBe(2);
  expect(seen.cards.length,label+' has cards').toBeGreaterThan(0);
  for(const c of seen.cards){expect(c.left,label+' left edge').toBeGreaterThanOrEqual(0);expect(c.right,label+' right edge').toBeLessThanOrEqual(seen.screen+1);expect(c.width,label+' card width').toBeGreaterThan(seen.screen*.36);expect(c.inner,label+' card overflow').toBeLessThanOrEqual(1);}
  if(seen.cards.length>1)expect(Math.abs(seen.cards[0].top-seen.cards[1].top),label+' first two side by side').toBeLessThan(2);
}
const JOB=uid(15,0);
const noSideways=(page,label)=>expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),{message:label+' sideways scroll'}).toBeLessThanOrEqual(1);
async function check(page,port,list){
  for(const [route,grid] of list){
    await page.goto('http://localhost:'+port+route);await ready(page);
    for(const width of [390,360]){await page.setViewportSize({width,height:844});await twoToARow(page,grid,route+' '+width);await noSideways(page,route+' '+width);}
  }
}
const phone={viewport:{width:390,height:844},hasTouch:true,isMobile:true};
test.use(phone);

test('public proofs sit two to a row on a phone',async({page})=>{
  await check(page,5001,[['/','.proofs-explore-grid'],['/proofs','.proofs-explore-grid'],['/builders/aisha-patel','.profile-works']]);
});
test('builder proofs sit two to a row on a phone',async({page})=>{
  await login(page,5002,'builder1@demo.test');
  await check(page,5002,[['/user/dashboard','.proof-grid'],['/user/proofs','.proof-grid'],['/user/explore','.explore-grid'],['/user/profile','.sp-work-grid']]);
});
test('company proofs sit two to a row on a phone',async({page})=>{
  await login(page,5005,'orbit-commerce-owner@demo.test');
  await check(page,5005,[['/company/talent','.talent-proofs'],['/company/builders/'+uid(1,0),'.portfolio-project-grid'],['/company/opportunities/'+JOB,'.wf-works']]);
});
test('submissions to a challenge sit two to a row on a phone',async({page})=>{
  await login(page,5005,'paperlane-studio-owner@demo.test');
  await check(page,5005,[['/company/challenges/'+uid(19,2),'.wf-works']]);
});
test('more work by the same builder sits two to a row on a phone',async({page})=>{
  await page.goto('http://localhost:5001/builders/aisha-patel');await ready(page);
  const href=await page.locator('.profile-work-title').first().getAttribute('href');
  await check(page,5001,[[href,'.proof-showcase [class*="grid-cols-2"]']]);
});

test('the menu of a proof stays on the screen in both columns',async({page})=>{
  await login(page,5002,'builder1@demo.test');await page.goto('http://localhost:5002/user/proofs');await ready(page);
  for(const n of [0,1]){
    await page.locator('.proof-grid').getByRole('button',{name:/^Actions for /}).nth(n).tap();
    const menu=page.getByRole('menu').filter({visible:true});await expect(menu).toHaveCount(1);
    const box=await menu.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(390);
    // Visible is not enough: a card with hidden overflow would cut the menu off.
    // Polled, because the menu grows into place when it opens.
    await expect.poll(()=>menu.evaluate(el=>[...el.querySelectorAll('[role^=menuitem]')].every(b=>{b.scrollIntoView({block:'nearest',behavior:'instant'});const r=b.getBoundingClientRect();return[r.left+4,r.right-4].every(x=>b.contains(document.elementFromPoint(x,r.top+r.height/2)));}))).toBe(true);
    await page.keyboard.press('Escape');await expect(menu).toHaveCount(0);
  }
});
test('the work and About on a public profile do not overlap on a phone',async({page})=>{
  await page.goto('http://localhost:5001/builders/aisha-patel');await ready(page);
  const [work,about]=await page.locator('.detail-grid > *').evaluateAll(els=>els.map(el=>{const b=el.getBoundingClientRect();return{top:b.top,bottom:b.bottom,width:b.width};}));
  expect(work.width).toBeGreaterThan(300);expect(about.width).toBeGreaterThan(300);expect(about.top).toBeGreaterThanOrEqual(work.bottom);
});
test('the numbers on About and the steps on For Companies fit a phone',async({page})=>{
  for(const [route,part] of [['/about','.about-stats > div'],['/companies','.company-how-it-works-row > div'],['/companies','.avatar-stack, .avatar-stack + span']]){
    await page.goto('http://localhost:5001'+route);await ready(page);
    for(const width of [390,360]){
      await page.setViewportSize({width,height:844});
      const boxes=await page.locator(part).evaluateAll(els=>els.map(el=>{const b=el.getBoundingClientRect();return{left:b.left,right:b.right,spill:el.scrollWidth-el.clientWidth};}));
      expect(boxes.length).toBeGreaterThan(1);
      for(const b of boxes){expect(b.left,part).toBeGreaterThanOrEqual(0);expect(b.right,part).toBeLessThanOrEqual(width+1);expect(b.spill,part).toBeLessThanOrEqual(1);}
      if(part.startsWith('.avatar'))expect(boxes[1].left).toBeGreaterThanOrEqual(boxes[0].right);
    }
  }
});
