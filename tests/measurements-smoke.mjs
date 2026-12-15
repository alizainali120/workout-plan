import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
try {
 for (const width of [320,390]) {
  const page=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true});
  await page.goto('http://localhost:3000');
  await page.getByRole('button',{name:'Progress'}).click();
  const input=page.locator('input[type=file]');
  const file={name:'synthetic.csv',mimeType:'text/csv',buffer:Buffer.from('Time,Weight,Body Fat\n"12/12/2026, 12:43 PM",100 kg,21.5%')};
  await input.setInputFiles(file);
  await page.getByText('2 new values', {exact:false}).waitFor();
  await page.getByRole('button',{name:'Save selected values'}).click();
  await page.getByText('Weight: 220.4623 lb').waitFor();
  await page.reload();
  await page.getByRole('button',{name:'Progress'}).click();
  await page.getByText('Weight: 220.4623 lb').waitFor();
  await input.setInputFiles(file);
  await page.getByText('2 duplicates', {exact:false}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true,`overflow at ${width}px`);
  await page.close();
 }
 console.log('Measurement import smoke passed at 320px and 390px.');
} finally {await browser.close()}
