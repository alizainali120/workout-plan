import {defaultProgramTemplate} from '../lib/program.ts';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
const account='00000000-0000-4000-8000-000000000001';
try{for(const width of [320,390]){
 const page=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true});let signedIn=false,record=null,first=true,firstId=null;
 await page.route('**/api/program-template',async route=>route.fulfill({status:200,json:{accountId:account,program:defaultProgramTemplate()}}));
 await page.route('**/api/seed-program',async route=>route.fulfill({status:200,json:{status:'ready'}}));
 await page.route('**/api/owner-login',async route=>{signedIn=true;await route.fulfill({status:200,json:{status:'signed_in'}})});
 await page.route('**/api/session-operation**',async route=>{await route.fulfill({status:signedIn?200:401,json:signedIn?{accountId:account,sessions:[],nextPage:null}:{error:'not_authenticated'}})});
 await page.route('**/api/measurements**',async route=>{
  if(route.request().method()==='GET'){await route.fulfill({status:200,json:{accountId:account,measurements:record?[record]:[],nextPage:null}});return}
  const body=route.request().postDataJSON();assert.equal(route.request().headers()['x-form-account'],account);
  if(route.request().method()==='POST'){
   if(first){first=false;firstId=body.measurement.id;record={id:firstId,observed_at:body.measurement.observedAt,local_date:'2026-12-12',metric:'weight',value:100,unit:'lb',source:'manual',manual_override:false};await route.abort('failed');return}
   assert.equal(body.measurement.id,firstId);await route.fulfill({status:200,json:{accepted:0,duplicates:1}});return;
  }
  if(route.request().method()==='PATCH'){record={...record,value:body.value,manual_override:true};await route.fulfill({status:200,json:{status:'updated'}});return}
  record=null;await route.fulfill({status:200,json:{status:'deleted'}});
 });
 await page.goto('http://localhost:3010');await page.getByLabel('Email').fill('synthetic@example.test');await page.getByLabel('Password').fill('synthetic-password');await page.getByRole('button',{name:'Sign in',exact:true}).click();
 await page.getByRole('button',{name:'Progress'}).click();await page.getByLabel('Value (lb)').fill('100');await page.getByLabel('Date and time').fill('2026-11-01T01:30');await page.getByRole('button',{name:'Save reading'}).click();await page.getByText('This local time is invalid or ambiguous',{exact:false}).waitFor();
 await page.getByLabel('Date and time').fill('2026-12-12T12:43');await page.getByRole('button',{name:'Save reading'}).click();await page.getByRole('button',{name:'Retry same reading'}).waitFor();await page.getByRole('button',{name:'Retry same reading'}).click();await page.getByText('Weight: 100 lb').waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`overflow at ${width}`);
 page.once('dialog',dialog=>dialog.accept('101'));await page.getByRole('button',{name:/Edit weight/}).click();await page.getByText('Weight: 101 lb').waitFor();page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:/Delete weight/}).click();await page.getByText('No measurements yet.').waitFor();await page.close();
}console.log('Cloud measurement smoke passed at 320px and 390px with synthetic responses.')}finally{await browser.close()}
