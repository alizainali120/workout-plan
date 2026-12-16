/**
 * Smoke test (FITNESS-SPEC acceptance): log a full Monday session offline on an
 * iPhone-sized viewport, reconnect, and check it syncs once with no duplicates.
 *
 * Run against a demo build:  NEXT_PUBLIC_DEMO_MODE=1 npm run build && NEXT_PUBLIC_DEMO_MODE=1 npm start -- -p 3100
 * then:                      BASE_URL=http://localhost:3100 npm run test:smoke
 * Set CHROME_PATH if Chrome is not in the default macOS location.
 */
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const base = process.env.BASE_URL ?? 'http://localhost:3100';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto(`${base}/#today`, { waitUntil: 'networkidle' });
await page.getByRole('button', { name: 'Change' }).click();
await page.getByRole('button', { name: /^Upper A/ }).click();

await context.setOffline(true);
let taps = 0;
const tap = async (locator) => { await locator.click(); taps++; };

await tap(page.getByRole('button', { name: 'Start workout' }));

// Bench press: tick one set by hand, then one tap per exercise for the rest.
await tap(page.getByRole('button', { name: 'Complete set 1' }).first());
await page.getByRole('button', { name: /Skip rest|Dismiss/ }).click().catch(() => {});
for (let i = 0; i < 5; i++) {
  await tap(page.getByRole('button', { name: /Same as last time|Log all sets/ }).first());
  await page.getByRole('button', { name: /Skip rest|Dismiss/ }).click().catch(() => {});
}
await tap(page.getByRole('button', { name: 'Finish workout' }));
await page.getByText('Workout done').waitFor();
await page.getByText(/Offline · \d+ to sync/).waitFor();
console.log(`Logged Monday offline in ${taps} taps`);
assert.ok(taps <= 10, `too many taps: ${taps}`);

await context.setOffline(false);
await page.evaluate(() => window.dispatchEvent(new Event('online')));
await page.getByText(/Offline|Syncing/).waitFor({ state: 'detached', timeout: 15000 });

// Reload: the session is still there once, with 16 sets (4+3+3+3+3).
await page.reload({ waitUntil: 'networkidle' });
const counts = await page.evaluate(async () => {
  const db = await new Promise((resolve, reject) => {
    const r = indexedDB.open('fitness-demo');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  const get = (key) => new Promise((resolve) => { const q = db.transaction('kv').objectStore('kv').get(key); q.onsuccess = () => resolve(q.result); });
  const data = await get('data');
  const queue = await get('queue');
  const today = data.sessions.filter((s) => s.finished_at && s.program_day_id === 1).sort((a, b) => b.started_at.localeCompare(a.started_at))[0];
  const sets = data.sets.filter((s) => s.session_id === today.id);
  return { sets: sets.length, unique: new Set(sets.map((s) => s.client_id)).size, slots: new Set(sets.map((s) => `${s.program_exercise_id}:${s.set_number}`)).size, queue: queue.length };
});
console.log(counts);
assert.equal(counts.queue, 0, 'queue drained');
assert.equal(counts.sets, 16, 'all Monday sets logged');
assert.equal(counts.unique, 16, 'no duplicate set ids');
assert.equal(counts.slots, 16, 'no duplicate set numbers');
assert.deepEqual(errors, []);
console.log('Smoke test passed');
await browser.close();
