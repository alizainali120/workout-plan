import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless:true, args:['--no-sandbox']});
try {
 for (const width of [320,390]) {
  const page=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true});
  await page.goto('http://localhost:3000');
  await page.getByText('LOCAL ONLY').waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true,`overflow at ${width}px`);
  const select=page.getByLabel('Choose a session');
  await select.selectOption('Monday');
  await page.getByRole('button',{name:'Start',exact:true}).click();
  await page.getByLabel('Warm-up 1 reps').fill('5');
  await page.getByLabel('Complete warm-up 1').click();
  await page.getByLabel('Set 1 reps').fill('8');
  await page.getByLabel('Complete set 1').click();
  await page.reload();
  await page.getByRole('button',{name:'Resume Upper A →'}).click();
  assert.equal(await page.getByLabel('Set 1 reps').inputValue(),'8');
  assert.equal(await page.getByLabel('Warm-up 1 reps').inputValue(),'5');
  await page.getByLabel('Undo warm-up 1').waitFor();
  await page.getByLabel('Undo set 1').waitFor();
  const timer=await page.locator('.timer strong').textContent();
  assert.notEqual(timer,'0:00');
  await page.close();
 }
 console.log('Mobile smoke passed at 320px and 390px.');
} finally { await browser.close(); }
