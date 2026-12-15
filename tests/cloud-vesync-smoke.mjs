import {defaultProgramTemplate} from '../lib/program.ts';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});const account='00000000-0000-4000-8000-000000000001';
try{for(const width of [320,390]){
 const page=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true});let signedIn=false,previews=0,commits=0;
 await page.route('**/api/program-template',async route=>route.fulfill({status:200,json:{accountId:account,program:defaultProgramTemplate()}}));
 await page.route('**/api/seed-program',async route=>route.fulfill({status:200,json:{status:'ready'}}));
 await page.route('**/api/owner-login',async route=>{signedIn=true;await route.fulfill({status:200,json:{status:'signed_in'}})});
 await page.route('**/api/session-operation**',async route=>route.fulfill({status:signedIn?200:401,json:signedIn?{accountId:account,sessions:[],nextPage:null}:{error:'not_authenticated'}}));
 await page.route('**/api/measurements**',async route=>route.fulfill({status:200,json:{accountId:account,measurements:[],nextPage:null}}));
 await page.route('**/api/measurement-review',async route=>route.fulfill({status:200,json:{accountId:account,flags:[]}}));
 await page.route('**/api/measurements/vesync',async route=>{const body=route.request().postDataJSON();assert.equal(route.request().headers()['x-form-account'],account);assert.equal(body.rows.length,2);assert.equal(body.rows[0].originalUnit,'kg');if(body.preview)previews++;else commits++;await route.fulfill({status:200,json:{new:2,duplicates:0,matched:0,uncertain:0,invalid:0,invalidRows:[]}})});
 await page.goto('http://localhost:3010');await page.getByLabel('Email').fill('synthetic@example.test');await page.getByLabel('Password').fill('synthetic-password');await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.getByRole('button',{name:'Progress'}).click();
 await page.getByLabel('CSV file').setInputFiles({name:'synthetic.csv',mimeType:'text/csv',buffer:Buffer.from('Time,Weight,Body Fat\n"12/12/2026, 12:43 PM",100 kg,20%')});await page.getByText('2 parsed values',{exact:false}).waitFor();await page.getByRole('button',{name:'Review selected data'}).click();await page.getByText('Database preview: 2 new',{exact:false}).waitFor();assert.equal(previews,1);assert.equal(commits,0);await page.getByRole('button',{name:'Save selected values'}).click();await page.getByText('Import complete: 2 new',{exact:false}).waitFor();assert.equal(commits,1);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.close();
}console.log('Cloud VeSync preview and import smoke passed at 320px and 390px with synthetic responses.')}finally{await browser.close()}
