// Needs the converter: docker build -t build-proof/converter converter && docker run -d --rm -p 127.0.0.1:8080:8080 build-proof/converter
import { resolve } from 'node:path';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { addFiles,blocks,inspect,login,newProof,publish,ready,root,saveState } from './helpers.mjs';
const accessible=async page=>expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa']).analyze()).violations).toEqual([]);
const fixture=name=>resolve(root,'converter/fixtures',name);
// Pages further down load when the reader gets near them; here they all have to arrive.
const loaded=async page=>{await page.locator('.proof-blocks img').evaluateAll(all=>all.forEach(img=>{img.loading='eager';}));await expect.poll(()=>page.locator('.proof-blocks img').evaluateAll(all=>all.filter(img=>!img.complete||!img.naturalWidth).length),{timeout:20000}).toBe(0);};

test('documents are read inside the proof, and their first page is the card picture',async({page})=>{
  test.setTimeout(180000);
  await login(page,5002,'builder1@demo.test');
  const title='Documents '+Date.now();
  await newProof(page,title,'A slide deck and a long report.');
  await addFiles(page,'File',[fixture('slides.pptx'),fixture('pages-35.pdf')]);
  // The builder can go on while the pages are made, then sees them.
  await expect(blocks(page).filter({hasText:'slides.pptx'}).getByRole('group',{name:'Pages of slides.pptx'}).getByRole('img')).toHaveCount(3,{timeout:60000});
  await expect(blocks(page).filter({hasText:'pages-35.pdf'})).toContainText('PDF, 35 pages',{timeout:60000});
  await inspect(page,'document-editor',1440);
  await expect(saveState(page)).toHaveText('Draft saved',{timeout:30000});
  const id=await publish(page);
  const slug=(await (await page.request.get('http://localhost:4000/api/v1/public/proofs?limit=50')).json()).data.find(p=>p.id===id).slug;

  for(const width of [390,1440]){
    await page.setViewportSize({width,height:width<640?844:1000});
    await page.goto('http://localhost:5001/proofs/'+slug);await ready(page);
    const deck=page.getByRole('region',{name:'slides.pptx'}),report=page.getByRole('region',{name:'pages-35.pdf'});
    await expect(deck).toContainText('PPTX, 3 pages');await expect(deck.getByRole('button',{name:/^Open slides\.pptx, page/})).toHaveCount(3);
    await expect(report.getByRole('button',{name:/^Open pages-35\.pdf, page/})).toHaveCount(5);
    await loaded(page);
    // A page fills the column and keeps its shape.
    const shape=await deck.getByRole('button',{name:'Open slides.pptx, page 1 of 3'}).evaluate(el=>{const b=el.getBoundingClientRect(),all=el.closest('section').getBoundingClientRect();return{fills:Math.abs(b.width-all.width)<2,ratio:b.width/b.height};});
    expect(shape.fills).toBe(true);expect(shape.ratio).toBeCloseTo(16/9,1);
    if(width===390)await accessible(page);
    await inspect(page,'document-proof',width);
    await report.getByRole('button',{name:'Show the first 30 pages'}).click();
    await expect(report.getByRole('button',{name:/^Open pages-35\.pdf, page/})).toHaveCount(30);
    await expect(report.getByRole('button',{name:'Open pages-35.pdf, page 6 of 35'})).toBeFocused();
    await expect(report).toContainText('These are the first 30 of 35 pages. Open the file to read the rest.');
  }
  // Every page opens full screen, and the arrows go on from the deck into the report.
  await page.getByRole('button',{name:'Open slides.pptx, page 3 of 3'}).click();
  const viewer=page.getByRole('dialog',{name:'Proof image gallery'});await expect(viewer).toContainText('slides.pptx, page 3 of 3');
  await page.keyboard.press('ArrowRight');await expect(viewer).toContainText('pages-35.pdf, page 1 of 35');
  await viewer.getByRole('button',{name:'Close gallery'}).click();

  await page.goto('http://localhost:5001/proofs');await ready(page);
  const card=page.locator('.proofs-explore-grid').locator('article, .proof-card, li').filter({hasText:title}).first();
  await expect.poll(()=>card.locator('img').first().getAttribute('src')).toContain('.pptx.card.webp');
});

test('cards load a small picture of an image and a frame of a video',async({page})=>{
  test.setTimeout(180000);
  await login(page,5002,'builder1@demo.test');
  for(const [kind,name] of [['Image','see-through.png'],['Video','black-start.mp4']]){
    const title=kind+' card '+Date.now();
    await newProof(page,title,'Work with one file.');await addFiles(page,kind,[fixture(name)]);
    await expect(saveState(page)).toHaveText('Draft saved',{timeout:30000});
    await publish(page);
    // The small picture is made in the background, so the list may show the full one, or none, for a moment.
    await expect.poll(async()=>(await (await page.request.get('http://localhost:4000/api/v1/public/proofs?limit=50')).json()).data.find(p=>p.title===title)?.thumbnailUrl,{timeout:60000}).toContain(name.slice(-4)+'.card.webp');
    await page.goto('http://localhost:5001/proofs');await ready(page);
    const image=page.locator('.proofs-explore-grid').locator('article, .proof-card, li').filter({hasText:title}).first().locator('img').first();
    await image.scrollIntoViewIfNeeded();await expect.poll(()=>image.evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
  }
});

test('a page whose link has run out gets a new one, not the document',async({page})=>{
  test.setTimeout(120000);
  await login(page,5002,'builder1@demo.test');
  await newProof(page,'Old links '+Date.now(),'A deck.');await addFiles(page,'File',[fixture('slides.pptx')]);
  await expect(blocks(page).getByRole('group',{name:'Pages of slides.pptx'}).getByRole('img')).toHaveCount(3,{timeout:60000});
  await expect(saveState(page)).toHaveText('Draft saved',{timeout:30000});
  // The first links the page gets are refused, as they are after five minutes. Links are stamped to the second, so wait
  // for the next one: a new link made in the same second would be the same link.
  const refused=new Set();
  await page.route('**/__local-storage/**.pages/**',async route=>{const key=route.request().url().split('?')[0];if(refused.has(key))return route.continue();refused.add(key);await new Promise(done=>setTimeout(done,1100));return route.fulfill({status:403});});
  await publish(page,{visibility:'Private'});
  await expect(page.getByRole('region',{name:'slides.pptx'})).toBeVisible();
  await loaded(page);expect(refused.size).toBe(3);
  await expect(page.locator('.proof-blocks')).not.toContainText('Image unavailable');
});

test('a file that cannot be read stays a file, and can be published before that is known',async({page})=>{
  test.setTimeout(120000);
  await login(page,5002,'builder1@demo.test');
  await newProof(page,'Broken '+Date.now(),'A damaged file.');
  const chooser=page.waitForEvent('filechooser');await page.getByRole('group',{name:'Add to your proof'}).getByRole('button',{name:'File',exact:true}).filter({visible:true}).click();
  await (await chooser).setFiles({name:'damaged.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n this is not a real document')});
  await expect(saveState(page)).toHaveText('Draft saved',{timeout:30000});
  await publish(page);
  await expect(page.locator('.proof-blocks')).toContainText('damaged.pdf');
  await expect(page.getByRole('button',{name:'Open damaged.pdf in a new tab'})).toBeVisible();
  await expect(page.locator('.proof-blocks img')).toHaveCount(0);
});
