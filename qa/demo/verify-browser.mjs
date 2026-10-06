// Run with Playwright's page fixture and the password from backend/.env.demo.
// Normal checks use the live API; no route interception or fake responses.
export async function verifyDemo(page,password,stage,outputRoot){
 const failures=[],checks=[],shots=[],consoleErrors=[],networkErrors=[];
 const browser=page.context().browser(),context=await browser.newContext({viewport:{width:1440,height:1000}}),p=await context.newPage();
 p.on('pageerror',e=>consoleErrors.push(e.message));
 p.on('response',r=>{if(r.status()>=400&&r.url().includes(':4000/')&&!r.url().includes('/auth/refresh'))networkErrors.push(r.status()+' '+r.url().split('?')[0]);});
 p.on('requestfailed',r=>{if(!r.failure()?.errorText.includes('ERR_ABORTED'))networkErrors.push(r.failure()?.errorText+' '+r.url().split('?')[0]);});
 const assert=(value,message)=>{if(!value)throw Error(message);checks.push(message);};
 async function visit(url,label,shot=true){await p.goto(url,{waitUntil:'domcontentloaded'});await p.waitForTimeout(800);assert(!(await p.locator('body').innerText()).includes('Could not load your account'),label+' session restores');const alerts=(await p.locator('[role=alert]').allTextContents()).filter(x=>x.trim());assert(!alerts.length,label+' has no error alerts');await p.locator('img').evaluateAll(xs=>xs.forEach(x=>x.loading='eager'));await p.waitForTimeout(350);const broken=await p.locator('img').evaluateAll(xs=>xs.filter(x=>!x.complete||!x.naturalWidth).map(x=>x.src));assert(!broken.length,label+' images load');const overflow=await p.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2);assert(!overflow,label+' fits viewport');if(shot){const file=outputRoot+'/'+label+'.png';await p.screenshot({path:file,fullPage:true});shots.push(file);}return await p.locator('#main-content').count()?await p.locator('#main-content').innerText():await p.locator('body').innerText();}
 async function login(port,email){await p.goto('http://localhost:'+port+'/login');await p.getByTestId('login-email').fill(email);await p.getByTestId('login-password').fill(password);await p.getByTestId('login-submit').click();await p.waitForURL('**/dashboard');await p.waitForTimeout(500);}
 try{
 if(stage==='public'){
  for(const [route,label] of [['/','public-home'],['/proofs','public-proofs'],['/proofs/demo-project-2','public-proof-detail'],['/builders/aisha-patel','public-builder'],['/companies','public-companies'],['/companies/orbit-commerce','public-company']])await visit('http://localhost:5001'+route,label);
  await visit('http://localhost:5001/proofs','public-pagination',false);assert(await p.locator('.proof-card-premium').count()===12,'First public page has 12 cards');await p.getByRole('button',{name:'Load more proofs'}).click();await p.waitForTimeout(700);assert(await p.locator('.proof-card-premium').count()===24,'Public load more appends 12 unique proofs');
  for(const width of [900,390]){await p.setViewportSize({width,height:1000});await visit('http://localhost:5001/proofs','public-proofs-'+width);await visit('http://localhost:5001/companies/orbit-commerce','public-company-'+width);}
 }
 if(stage==='builder'){
  await login(5002,'builder1@demo.test');
  const routes=['dashboard','proofs','proofs/d3000000-0000-4000-8000-000000060000','opportunities','opportunities/fieldnote-finance/demo-role-10','applications','applications/d3000000-0000-4000-8000-000000160000','challenges','challenges/d3000000-0000-4000-8000-000000190002','bookmarks','notifications','messages','settings'];
  for(const route of routes)await visit('http://localhost:5002/user/'+route,'builder-'+route.split('/')[0]+(route.includes('/')?'-detail':''));
  await visit('http://localhost:5002/user/proofs','builder-proof-pagination',false);assert(await p.locator('.live-grid article').count()===12,'Builder first proof page has 12 cards');await p.getByRole('button',{name:'Load more',exact:true}).click();await p.waitForTimeout(500);assert(await p.locator('.live-grid article').count()===13,'Builder pagination returns all 13 proofs');await p.getByLabel('Proof status').selectOption('REJECTED');await p.waitForTimeout(500);assert(await p.locator('.live-grid article').count()===1,'Builder status filtering returns rejected proof');
  await visit('http://localhost:5002/user/bookmarks?saveProof=d3000000-0000-4000-8000-000000060020','builder-save-proof',false);await p.getByRole('button',{name:'Save this proof',exact:true}).click();await p.waitForTimeout(600);assert(await p.locator('.live-grid article').count()===11,'Proof save persists through API');await p.locator('.live-grid article').filter({hasText:'Subscription unit economics - Sana'}).getByRole('button',{name:/Remove/}).click();await p.waitForTimeout(500);assert(await p.locator('.live-grid article').count()===10,'Proof removal persists through API');
  await p.getByRole('button',{name:'Opportunities',exact:true}).click();await p.waitForTimeout(500);assert(await p.locator('.live-grid article').count()===6,'Saved opportunities show seeded records');await p.getByRole('button',{name:'Challenges',exact:true}).click();await p.waitForTimeout(500);assert(await p.locator('.live-grid article').count()===3,'Saved challenges show seeded records');
  for(const width of [900,390]){await p.setViewportSize({width,height:1000});await visit('http://localhost:5002/user/dashboard','builder-dashboard-'+width);await visit('http://localhost:5002/user/messages','builder-messages-'+width);}
 }
 if(stage==='company'){
  await login(5005,'orbit-commerce-owner@demo.test');
  for(const route of ['dashboard','talent','saved-talent','applications','opportunities','challenges','messages','profile','settings','offices','team','verification'])await visit('http://localhost:5005/company/'+route,'company-'+route);
  await visit('http://localhost:5005/company/messages','company-chat',false);await p.locator('.chat-conversation').first().click();await p.waitForTimeout(400);assert(await p.locator('.chat-message').count()===6,'Company conversation contains six seeded messages');
  for(const width of [900,390]){await p.setViewportSize({width,height:1000});await visit('http://localhost:5005/company/dashboard','company-dashboard-'+width);await visit('http://localhost:5005/company/talent','company-talent-'+width);}
 }
 if(stage==='flows'){
  const stamp='Local demo QA '+Date.now();
  await login(5002,'builder1@demo.test');
  await visit('http://localhost:5002/user/opportunities/fieldnote-finance/demo-role-10','flow-opportunity',false);
  await p.locator('textarea').fill(stamp+' application');await p.getByRole('button',{name:'Commerce analytics workspace',exact:true}).click();await p.getByRole('button',{name:'Submit application',exact:true}).click();await p.getByText('Application submitted.',{exact:true}).waitFor();checks.push('Builder applied with owned verified proof');
  await visit('http://localhost:5002/user/applications','flow-application-persistence',false);assert(await p.locator('.live-list article').count()===3,'Application persists after navigation');
  await visit('http://localhost:5002/user/challenges/d3000000-0000-4000-8000-000000190002','flow-challenge',false);await p.getByLabel('Choose your proof').selectOption('d3000000-0000-4000-8000-000000060000');await p.getByLabel('Submission note').fill(stamp+' challenge');await p.getByRole('checkbox').check();await p.getByRole('button',{name:'Submit proof',exact:true}).click();await p.waitForTimeout(700);assert(!(await p.locator('[role=alert]').allTextContents()).some(x=>x.trim()),'Challenge submission succeeds');await p.reload();await p.waitForTimeout(800);assert(await p.getByLabel('Submission note').inputValue()===stamp+' challenge','Challenge submission persists');
  await visit('http://localhost:5002/user/messages','flow-builder-message',false);await p.locator('.chat-conversation').filter({hasText:'Orbit Commerce'}).first().click();await p.getByLabel('Message',{exact:true}).fill(stamp+' hello');await p.getByRole('button',{name:'Send message',exact:true}).click();await p.locator('.chat-message').filter({hasText:stamp+' hello'}).waitFor();checks.push('Builder sent message through real API');
  await context.clearCookies();await login(5005,'orbit-commerce-owner@demo.test');await visit('http://localhost:5005/company/messages','flow-company-message',false);await p.locator('.chat-conversation').filter({hasText:'Aisha Patel'}).click();await p.locator('.chat-message').filter({hasText:stamp+' hello'}).waitFor();checks.push('Company received builder message');await p.getByLabel('Message',{exact:true}).fill(stamp+' reply');await p.getByRole('button',{name:'Send message',exact:true}).click();await p.locator('.chat-message').filter({hasText:stamp+' reply'}).waitFor();checks.push('Company replied through real API');
  await context.clearCookies();await login(5005,'paperlane-studio-owner@demo.test');await visit('http://localhost:5005/company/challenges/d3000000-0000-4000-8000-000000190002','flow-company-submission',false);assert((await p.locator('body').innerText()).includes('Aisha Patel'),'Company sees submitted builder snapshot');
 }
 if(stage==='empty'){
  await login(5002,'builder30@demo.test');for(const route of ['dashboard','proofs','applications','bookmarks','notifications','messages']){const text=await visit('http://localhost:5002/user/'+route,'empty-'+route);assert(!text.includes('Commerce analytics workspace'),'Empty '+route+' contains no demo fallback');}
 }
 assert(!consoleErrors.length,'No uncaught browser exceptions');assert(!networkErrors.length,'No unexpected failed requests');
 }catch(e){failures.push(e.message);await p.screenshot({path:outputRoot+'/'+stage+'-failure.png',fullPage:true});}
 finally{await context.close();}
 return {stage,checks,failures,consoleErrors,networkErrors,screenshots:shots};
}
