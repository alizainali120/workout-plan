import type { NextRequest } from 'next/server';
import { cleanBarcode, lookupBarcode, sameBarcode } from '@/lib/barcode';
import type { Food } from '@/lib/data/types';
import { addDays, localDateOf } from '@/lib/dates';
import { logFrom, totals } from '@/lib/food';
import { matchSpoken } from '@/lib/food-match';
import { authenticate, json } from '@/lib/server/token-auth';

const fmtServings = (n: number) => (n === 1 ? '' : n === 0.5 ? 'half ' : `${n} × `);

/**
 * "Log food" from an iPhone Shortcut (Siri, the Action button, a widget):
 * { "text": "two eggs and a greek yogurt" } or { "barcode": "0123456789012" }.
 * Logs today's foods and answers with one sentence for the Shortcut to show or speak.
 */
export async function POST(request: NextRequest) {
  const auth = await authenticate(request);
  if ('error' in auth) return auth.error;
  const { sb, userId, timeZone } = auth;

  let body: { text?: unknown; barcode?: unknown };
  try {
    body = JSON.parse((await request.text()).slice(0, 4000));
  } catch {
    return json({ error: 'Invalid JSON', message: 'The Shortcut sent something unreadable.' }, 400);
  }
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 500) : '';
  const barcode = typeof body.barcode === 'string' || typeof body.barcode === 'number' ? cleanBarcode(String(body.barcode)) : null;
  if (!text && !barcode) return json({ error: 'Send text or barcode', message: 'Say what you ate, or scan a barcode.' }, 400);

  const now = new Date();
  const today = localDateOf(now.toISOString(), timeZone);
  const [{ data: foodRows, error: foodError }, { data: recent }] = await Promise.all([
    sb.from('foods').select('*').eq('user_id', userId).eq('archived', false),
    sb.from('food_logs').select('food_id').eq('user_id', userId).gte('date', addDays(today, -60)),
  ]);
  if (foodError) return json({ error: 'Server error', message: 'Could not read your foods. Try again.' }, 500);
  const foods = (foodRows ?? []).map((f) => ({ ...f, kcal: Number(f.kcal), protein_g: Number(f.protein_g), carbs_g: Number(f.carbs_g), fat_g: Number(f.fat_g) })) as Food[];

  const picks: { food: Food; servings: number }[] = [];
  const missing: string[] = [];

  if (barcode) {
    let food = foods.find((f) => sameBarcode(f.barcode, barcode)) ?? null;
    if (!food) {
      let scanned;
      try {
        scanned = await lookupBarcode(barcode, fetch, { 'User-Agent': 'FormFitnessTracker/1.0' });
      } catch {
        return json({ error: 'Lookup failed', message: 'Could not reach Open Food Facts. Try again, or log it in the app.' }, 502);
      }
      if (!scanned) return json({ logged: 0, message: `Barcode ${barcode} is not in Open Food Facts. Scan it in the app once and fill it in from the label; after that this works.` });
      food = { ...scanned, id: crypto.randomUUID(), estimate: false, archived: false, updated_at: now.toISOString() };
      const { error } = await sb.from('foods').insert({ ...food, user_id: userId });
      if (error) return json({ error: 'Server error', message: 'Found it, but could not save it. Try again.' }, 500);
    }
    picks.push({ food, servings: 1 });
  }

  if (text) {
    const usage = new Map<string, number>();
    for (const l of recent ?? []) if (l.food_id) usage.set(l.food_id, (usage.get(l.food_id) ?? 0) + 1);
    for (const m of matchSpoken(text, foods, usage)) {
      if (m.food) picks.push({ food: m.food, servings: m.item.servings });
      else missing.push(m.item.phrase);
    }
  }

  const rows = picks.map((p) => logFrom(p.food, p.servings, today, now));
  if (rows.length) {
    const { error } = await sb.from('food_logs').insert(rows.map((r) => ({ ...r, user_id: userId })));
    if (error) return json({ error: 'Server error', message: 'Could not save. Try again.' }, 500);
  }

  const { data: dayRows } = await sb.from('food_logs').select('kcal, protein_g, carbs_g, fat_g').eq('user_id', userId).eq('date', today);
  const day = totals((dayRows ?? []).map((r) => ({ kcal: Number(r.kcal), protein_g: Number(r.protein_g), carbs_g: Number(r.carbs_g), fat_g: Number(r.fat_g) })) as never);

  const parts: string[] = [];
  if (rows.length) parts.push(`Logged ${picks.map((p, i) => `${fmtServings(p.servings)}${p.food.name} (${rows[i].kcal} kcal)`).join(', ')}.`);
  if (missing.length) parts.push(`Not in your foods: ${missing.join(', ')}. Add ${missing.length === 1 ? 'it' : 'them'} in the app once.`);
  parts.push(`Today: ${Math.round(day.kcal).toLocaleString('en-US')} kcal, ${Math.round(day.protein_g)} g protein.`);
  return json({ logged: rows.length, missing, message: parts.join(' ') });
}
