import {fileURLToPath} from 'node:url';
import {test,expect} from '@playwright/test';
import {login,ready,inspect,assets,uid,photoStatus,newProof,blocks,saveState,addFiles,publish} from './helpers.mjs';
test('multiple proof uploads, retry, captions, cover and company portfolio review',async({page})=>{
  test.setTimeout(240000);
  await login(page,5002,'builder1@demo.test');
  const title='QA image portfolio '+Date.now();
  let failures=0;await page.route('**/proofs/*/files/*/complete',async route=>{if(!failures++){await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:{code:'QA_RETRY',message:'Try the upload again.'}})});}else await route.continue();});
  await newProof(page,title,'A real upload regression for the portfolio gallery.');
  // Two images dropped together sit in one grid. The one that fails keeps its place and can be tried again.
  await page.getByLabel('Upload proof files').setInputFiles(assets);await expect(blocks(page)).toHaveCount(1);await expect(page.getByRole('region',{name:/^Grid of 2/})).toBeVisible();
  const retry=page.getByRole('button',{name:/^Try evidence-\d\.png again$/});await expect(retry).toHaveCount(1);await retry.click();await expect(retry).toHaveCount(0);await page.unroute('**/proofs/*/files/*/complete');
  await page.getByRole('button',{name:/^Add a caption: Grid of 2/}).click();await page.getByLabel('Caption for image 1').fill('Chosen portfolio cover');await expect(saveState(page)).toHaveText('Draft saved');await inspect(page,'proof-multiple-editor',390);
  const id=await publish(page,{cover:2});
  await page.getByRole('button',{name:/Open image 1/}).click();await expect(page.getByRole('dialog',{name:'Proof image gallery'})).toBeVisible();await page.keyboard.press('ArrowRight');await expect(page.locator('.media-lightbox-head')).toContainText('2 / 2');await page.keyboard.press('Escape');await expect(page.getByRole('dialog',{name:'Proof image gallery'})).not.toBeVisible();await expect(page.getByRole('button',{name:/Open image 1/})).toBeFocused();
  await login(page,5005,'orbit-commerce-owner@demo.test');await page.goto('http://localhost:5005/company/builders/'+uid(1,0));await page.getByRole('link',{name:'Open '+title,exact:true}).click();await page.getByRole('button',{name:/Open image 1/}).click();await inspect(page,'company-portfolio-gallery',390);await expect.poll(()=>page.locator('.media-lightbox').evaluate(el=>{const r=el.getBoundingClientRect();return Math.abs(r.left-(innerWidth-r.width)/2)<2;})).toBe(true);await page.keyboard.press('Escape');await page.getByRole('link',{name:'Back to profile',exact:true}).click();await page.getByRole('button',{name:'Featured',exact:true}).click();await page.getByRole('button',{name:'About',exact:true}).click();await expect(page.getByRole('heading',{name:'Experience',exact:true})).toBeVisible();
  const publicPage=await page.context().newPage();await publicPage.goto('http://localhost:5001/proofs');await publicPage.waitForLoadState('networkidle');await publicPage.getByRole('link',{name:new RegExp(title)}).first().locator('.proof-card-btn').click();await expect(publicPage).toHaveURL(/\/proofs\/qa-image-portfolio-/);await expect(publicPage.getByRole('button',{name:/Open image/})).toHaveCount(2);await publicPage.getByRole('button',{name:/Open image 1/}).click();await expect(publicPage.getByRole('dialog',{name:'Proof image gallery'})).toBeVisible();await inspect(publicPage,'public-uploaded-proof-gallery',390);await publicPage.close();
  test.info().annotations.push({type:'created-proof',description:id});
});

test('challenge image references, cover persistence and builder submission review',async({page})=>{
  test.setTimeout(240000);await login(page,5005,'orbit-commerce-owner@demo.test');await page.goto('http://localhost:5005/company/challenges/new');await ready(page);const title='QA visual challenge '+Date.now();
  await page.getByLabel('Challenge title').fill(title);await page.getByRole('button',{name:'TypeScript',exact:true}).click();await page.getByRole('button',{name:/Challenge brief/}).click();await page.getByLabel('Objective').fill('Create a clear, accessible interface using the supplied reference images.');await page.getByLabel('Deliverables').fill('Submit a project proof with a description and image evidence.');await page.getByLabel('Quality of work',{exact:true}).check();await page.getByLabel('Upload challenge references').setInputFiles(assets);await expect(page.locator('.evidence-tile')).toHaveCount(2);await page.locator('.evidence-tile').last().getByRole('button',{name:'Use as cover'}).click();await expect(page.locator('.evidence-tile').last()).toContainText('Cover image');await page.getByRole('button',{name:/Timeline and rewards/}).click();await page.getByLabel('Submission deadline').fill(new Date(Date.now()+30*86400000).toISOString().slice(0,10));await page.getByRole('button',{name:/Challenge brief/}).click();await expect(page.locator('.evidence-tile')).toHaveCount(2);await expect(page.locator('.evidence-tile').last()).toContainText('Cover image');await inspect(page,'challenge-multiple-editor',390);await page.getByRole('button',{name:/Review/}).click();await page.getByRole('button',{name:'Publish challenge',exact:true}).click();await expect(page).toHaveURL(/\/company\/challenges\/[a-f0-9-]+$/);const challengeId=page.url().split('/').at(-1);await expect(page.getByRole('img',{name:title+' cover'})).toBeVisible();
  await login(page,5002,'builder1@demo.test');await page.goto('http://localhost:5002/user/challenges/'+challengeId);await expect(page.getByRole('button',{name:/Open image/})).toHaveCount(2);await page.getByRole('button',{name:'Join challenge'}).click();await expect(page.getByText('You joined this challenge.')).toBeVisible();await page.getByRole('link',{name:'Submit your work'}).click();await expect(page.getByTestId('proof-choice').first()).toBeVisible();const all=page.getByRole('button',{name:/^Show all \d+ proofs/});if(await all.count())await all.click();await page.getByTestId('proof-choice').filter({hasText:'Commerce analytics workspace'}).first().click();await expect(page.getByRole('button',{name:'Submit to challenge',exact:true})).toBeDisabled();const boxes=page.getByRole('checkbox');for(let i=0,n=await boxes.count();i<n;i++)await boxes.nth(i).check();await page.getByRole('button',{name:'Submit to challenge',exact:true}).click();await expect(page.getByText(/Your submission has been saved/)).toBeVisible();await inspect(page,'builder-challenge-uploaded-images',390);
  await login(page,5005,'orbit-commerce-owner@demo.test');await page.goto('http://localhost:5005/company/challenges/'+challengeId);await page.getByTestId('submission-card').getByRole('link',{name:/^Review /}).click();await page.getByRole('link',{name:/View builder portfolio/}).click();await expect(page.getByRole('heading',{name:'Submitted proof snapshots'})).toBeVisible();await page.getByRole('link',{name:'Open Commerce analytics workspace'}).first().click();await expect(page.getByRole('button',{name:/Open image/})).not.toHaveCount(0);await inspect(page,'challenge-submission-portfolio',390);
});

test('builder avatar and company gallery uploads',async({page})=>{
  test.setTimeout(180000);await login(page,5002,'builder1@demo.test');await page.goto('http://localhost:5002/user/settings');await page.getByLabel('Upload profile photo').setInputFiles(assets[0]);await expect(photoStatus(page)).toContainText('Photo updated');await expect(page.getByRole('img',{name:'Your profile'})).toBeVisible();await page.reload();await expect(page.getByRole('img',{name:'Your profile'})).toBeVisible();await inspect(page,'builder-avatar-settings',390);
  await login(page,5005,'orbit-commerce-owner@demo.test');await page.goto('http://localhost:5005/company/profile');await ready(page);await page.getByLabel('Upload company logo').setInputFiles(assets[0]);await expect(page.locator('.feedback')).toContainText('Image uploaded');await page.getByRole('button',{name:'Company media',exact:true}).click();await page.reload();await page.waitForLoadState('networkidle');await page.getByRole('button',{name:'Company media',exact:true}).click();let previous=await page.locator('form .company-gallery img').count();while(previous>6){await page.locator('form .company-gallery').getByRole('button',{name:'Remove',exact:true}).last().click();previous--;await expect(page.locator('form .company-gallery img')).toHaveCount(previous);}await page.getByLabel('Upload company gallery images').setInputFiles(assets);await expect(page.locator('form .company-gallery img')).toHaveCount(previous+2);await expect(page.locator('.feedback')).toContainText('Gallery images uploaded');await inspect(page,'company-multiple-gallery',390);
});

test('video evidence: upload, video block, YouTube embed, and playback on the public page',async({page})=>{
  test.setTimeout(240000);
  // WebM because Playwright's Chromium has no H.264 decoder; the API's MP4/MOV checks are unit-tested.
  const video=fileURLToPath(new URL('../fixtures/evidence-video.webm',import.meta.url));
  const youTube='https://www.youtube.com/watch?v=dQw4w9WgXcQ',embed='iframe[src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"]';
  await login(page,5002,'builder1@demo.test');
  const title='QA video proof '+Date.now();
  await newProof(page,title,'A real upload regression for video evidence.');
  // Dropped, pasted as a link, and added with the Video button: all three play on the canvas.
  await page.getByLabel('Upload proof files').setInputFiles(video);await expect(page.locator('.pc-block video')).toHaveCount(1);
  await page.getByRole('button',{name:'Link',exact:true}).first().click();await page.getByLabel('Link',{exact:true}).fill(youTube);await page.keyboard.press('Enter');await expect(page.locator('.pc-block '+embed)).toHaveCount(1);
  await addFiles(page,'Video',video);await expect(page.locator('.pc-block video')).toHaveCount(2);await expect(saveState(page)).toHaveText('Draft saved');
  const id=await publish(page);
  await expect(page.locator('.proof-blocks video')).toHaveCount(2);await expect(page.locator('.proof-blocks '+embed)).toHaveCount(1);
  const publicPage=await page.context().newPage();await publicPage.goto('http://localhost:5001/proofs');await publicPage.waitForLoadState('networkidle');await publicPage.getByRole('link',{name:new RegExp(title)}).first().locator('.proof-card-btn').click();await expect(publicPage).toHaveURL(/\/proofs\/qa-video-proof-/);
  await expect(publicPage.locator('.proof-blocks video')).toHaveCount(2);await expect(publicPage.locator('.proof-blocks '+embed)).toHaveCount(1);
  // HAVE_METADATA or better: the signed link loaded and the browser decoded the file.
  for(const index of [0,1])await expect.poll(()=>publicPage.locator('video').nth(index).evaluate(el=>el.readyState),{timeout:20000}).toBeGreaterThanOrEqual(1);
  await expect(publicPage.getByText('Video unavailable')).toHaveCount(0);await inspect(publicPage,'public-uploaded-proof-video',390);
  test.info().annotations.push({type:'created-proof',description:id});
});

test('a video plays in its own shape: upright stays upright, wide fills the column, and neither gets black bars',async({page})=>{
  test.setTimeout(240000);
  const fixture=name=>fileURLToPath(new URL('../fixtures/'+name,import.meta.url));
  const boxes=async(on,scope)=>{
    await expect(on.locator(scope+' video')).toHaveCount(2);
    for(const index of [0,1])await expect.poll(()=>on.locator(scope+' video').nth(index).evaluate(el=>el.readyState),{timeout:20000}).toBeGreaterThanOrEqual(1);
    return on.locator(scope+' video').evaluateAll(all=>all.map(el=>{const b=el.getBoundingClientRect(),column=el.closest('figure, .pc-block').getBoundingClientRect();return{box:b.width/b.height,own:el.videoWidth/el.videoHeight,fills:b.width/column.width,height:b.height/innerHeight,centred:Math.abs((b.left+b.right)-(column.left+column.right))<4};}));
  };
  const check=([upright,wide])=>{
    expect(upright.own).toBeLessThan(1);expect(wide.own).toBeGreaterThan(1);
    // The box has the shape of the picture, so there is no room left for bars.
    for(const video of [upright,wide]){expect(Math.abs(video.box/video.own-1)).toBeLessThan(0.01);expect(video.centred).toBe(true);}
    expect(upright.height).toBeLessThan(0.9);expect(wide.fills).toBeGreaterThan(0.98);
  };
  await login(page,5002,'builder1@demo.test');
  await newProof(page,'Video shapes '+Date.now(),'One upright and one wide video.');
  for(const name of ['upright-video.webm','evidence-video.webm'])await addFiles(page,'Video',fixture(name));
  await expect(page.locator('.pc-block video')).toHaveCount(2);await expect(saveState(page)).toHaveText('Draft saved',{timeout:30000});
  check(await boxes(page,'.pc-block'));
  const id=await publish(page);check(await boxes(page,'.proof-blocks'));
  const proof=(await (await page.request.get('http://localhost:4000/api/v1/public/proofs?limit=50')).json()).data.find(p=>p.id===id);
  expect(proof.contentBlocks.map(block=>block.ratio<1)).toEqual([true,false]);
  for(const width of [390,1440]){
    await page.setViewportSize({width,height:width<640?844:900});await page.goto('http://localhost:5001/proofs/'+proof.slug);await ready(page);
    check(await boxes(page,'.proof-blocks'));await inspect(page,'video-shapes',width);
  }
});
