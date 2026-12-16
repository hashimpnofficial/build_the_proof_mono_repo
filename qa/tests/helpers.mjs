import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect } from '@playwright/test';
export const root=resolve(import.meta.dirname,'../..');
export const password=readFileSync(resolve(root,'backend/.env.demo'),'utf8').match(/^SEED_PASSWORD=(.*)$/m)[1].trim();
export const uid=(group,n)=>`d3000000-0000-4000-8000-${String(group*10000+n).padStart(12,'0')}`;
export const screenshots=resolve(root,'qa/test-results/screenshots');mkdirSync(screenshots,{recursive:true});
/** The company workspace draws its sidebar as an aside; the builder workspace as a named nav (a drawer button on phones). */
export const sidebar='aside, #workspace-nav, [data-testid=topbar]';
/** The photo card's own message. Astryx buttons each carry an empty live region, so a page-wide role=status is ambiguous. */
export const photoStatus=page=>page.locator('.avatar-uploader p[role=status]');
export async function login(page,port,email){await page.goto('about:blank');await page.context().clearCookies();await page.goto('http://localhost:'+port+'/login');await page.waitForLoadState('networkidle');await page.getByTestId('login-email').fill(email);await page.getByTestId('login-password').fill(password);await page.getByTestId('login-submit').click();await expect(page).toHaveURL(/dashboard/);await page.waitForLoadState('networkidle');await expect(page.locator(sidebar).first()).toBeAttached();}
export async function ready(page){await page.locator('main, [role=main]').first().waitFor();await expect(page.locator('body')).not.toContainText('Could not load your workspace');await expect(page.locator('[aria-busy=true]')).toHaveCount(0,{timeout:30000});await page.evaluate(()=>document.fonts.ready);}
export async function inspect(page,label,width=1440){await page.setViewportSize({width,height:width<640?844:1000});await ready(page);await page.locator('img').evaluateAll(images=>images.forEach(img=>img.loading='eager'));await expect.poll(()=>page.locator('img').evaluateAll(images=>images.filter(img=>!img.complete||!img.naturalWidth).map(img=>img.alt)),{timeout:20000}).toEqual([]);await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2)).toBe(true);await page.screenshot({path:resolve(screenshots,`${label}-${width}.png`),fullPage:true});}
export const assets=[resolve(root,'backend/prisma/demo/assets/evidence-0.png'),resolve(root,'backend/prisma/demo/assets/evidence-1.png')];
/** Opens the canvas for a new proof, with its title and summary filled in. */
export async function newProof(page,title,summary){await page.goto('http://localhost:5002/user/proofs/new');await ready(page);await page.getByLabel('Project title').fill(title);await page.getByLabel('Summary',{exact:true}).fill(summary);}
export const blocks=page=>page.locator('.pc-block');
export const saveState=page=>page.getByTestId('save-state');
/** Adds files through one of the "Add to your proof" buttons, which open the system file picker. */
export async function addFiles(page,kind,files){const chooser=page.waitForEvent('filechooser');await page.getByRole('group',{name:'Add to your proof'}).getByRole('button',{name:kind,exact:true}).filter({visible:true}).click();await (await chooser).setFiles(files);}
/** Fills the Publish panel and publishes. Returns the proof's id. */
export async function publish(page,{category='Programming',skill='TypeScript',visibility='Public',cover}={}){await page.getByRole('button',{name:'Open the publish panel'}).click();if(cover)await page.getByRole('button',{name:`Use image ${cover} as the cover`}).click();await choose(page,'Category',category);await page.getByRole('button',{name:skill,exact:true}).click();await chooseVisibility(page,visibility);await page.getByRole('button',{name:'Publish proof',exact:true}).click();await expect(page).toHaveURL(/\/user\/proofs\/[a-f0-9-]+$/);await expect(page.locator('.proof-showcase h1')).toBeVisible();return page.url().split('/').at(-1);}
/** Picks an option in an Astryx Selector, which is a combobox named by its label rather than a native select.
 *  The name starts with the label; a required or optional field adds a marker after it. */
export const fieldName=label=>new RegExp('^'+label.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
export async function choose(page,label,option){await page.getByRole('combobox',{name:fieldName(label)}).click();await page.getByRole('option',{name:option,exact:true}).click();}
/** Picks a visibility card in the Publish panel. */
export async function chooseVisibility(page,label){await page.getByRole('group',{name:'Who can see this proof?'}).getByText(label,{exact:true}).click();}
