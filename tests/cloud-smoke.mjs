import {defaultProgramTemplate} from '../lib/program.ts';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
const account='00000000-0000-4000-8000-000000000001';
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 let signedIn=false,revision=0,session=null,loseNext=false;const receipts=new Map();let failedId=null;
 await page.route('**/api/program-template',async route=>route.fulfill({status:200,json:{accountId:account,program:defaultProgramTemplate()}}));
 await page.route('**/api/seed-program',async route=>route.fulfill({status:200,json:{status:'ready'}}));
 await page.route('**/api/owner-login',async route=>{signedIn=true;await route.fulfill({status:200,json:{status:'signed_in'}})});
 await page.route('**/api/owner-logout',async route=>{signedIn=false;await route.fulfill({status:200,json:{status:'signed_out'}})});
 await page.route('**/api/session-operation**',async route=>{
  if(route.request().method()==='GET'){if(!signedIn){await route.fulfill({status:401,json:{error:'not_authenticated'}});return}await route.fulfill({status:200,json:{accountId:account,sessions:session?[session]:[],nextPage:null}});return}
  const input=route.request().postDataJSON();assert.equal(route.request().headers()['x-form-account'],account);
  if(receipts.has(input.operationId)){await route.fulfill({status:200,json:receipts.get(input.operationId)});return}
  assert.equal(input.baseRevision,revision||null);revision++;const result={status:'applied',revision};receipts.set(input.operationId,result);
  session={id:input.sessionId,...input.document,rest_end_at:input.document.rest_end_at||null,revision};
  if(loseNext){loseNext=false;failedId=input.operationId;await route.abort('failed');return}
  await route.fulfill({status:200,json:result});
 });
 await page.goto('http://localhost:3010');await page.getByLabel('Email').fill('synthetic@example.test');await page.getByLabel('Password').fill('synthetic-password');await page.getByRole('button',{name:'Sign in',exact:true}).click();
 await page.getByText('Private sync is in testing.',{exact:false}).waitFor();await page.getByLabel('Choose a session').selectOption('Monday');await page.getByRole('button',{name:'Start',exact:true}).click();
 await page.getByText('Synced',{exact:true}).waitFor();assert.equal(revision,1);
 loseNext=true;await page.getByLabel('Set 1 reps').fill('8');await page.getByLabel('Complete set 1').click();
 await page.waitForFunction(()=>document.body.textContent?.includes('Synced'),{timeout:15000});
 await page.waitForTimeout(500);if((await page.locator('body').textContent()).includes('Pending sync')){await page.evaluate(()=>window.dispatchEvent(new Event('online')));await page.getByText('Synced',{exact:true}).waitFor()}
 assert.ok(failedId);assert.ok(receipts.has(failedId));assert.equal(session.prescription.entries[0].sets[0].reps,'8');assert.equal(session.prescription.entries[0].sets[0].done,true);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.reload();await page.getByRole('button',{name:'Resume Upper A →'}).click();assert.equal(await page.getByLabel('Set 1 reps').inputValue(),'8');
 await page.getByRole('button',{name:'Settings'}).click();page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Sign out'}).click();await page.getByLabel('Email').waitFor();
 console.log('Experimental cloud smoke passed with synthetic responses and replay.');
}finally{await browser.close()}
