import { addDays } from './dates';
import type { Food, FoodLog } from './data/types';

/** Daily targets for a slow cut while lifting (see docs/TRAINING-PLAN.md). */
export const TARGETS = { kcal: 2400, protein_g: 160, carbs_g: 280, fat_g: 70 } as const;

export type Macros = { kcal: number; protein_g: number; carbs_g: number; fat_g: number };

const r1 = (x: number) => Math.round(x * 10) / 10;

export function totals(logs: readonly FoodLog[]): Macros {
  return logs.reduce<Macros>(
    (t, l) => ({ kcal: t.kcal + l.kcal, protein_g: t.protein_g + l.protein_g, carbs_g: t.carbs_g + l.carbs_g, fat_g: t.fat_g + l.fat_g }),
    { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
  );
}

/** A log row for `servings` of a food, with totals copied in. */
export function logFrom(food: Food, servings: number, date: string, now = new Date()): FoodLog {
  return {
    id: crypto.randomUUID(),
    date,
    logged_at: now.toISOString(),
    food_id: food.id,
    name: food.name,
    servings,
    kcal: Math.round(food.kcal * servings),
    protein_g: r1(food.protein_g * servings),
    carbs_g: r1(food.carbs_g * servings),
    fat_g: r1(food.fat_g * servings),
    updated_at: now.toISOString(),
  };
}

/**
 * A logged entry changed to `servings`. Per-serving numbers come from `food`
 * when given (to pick up a corrected food), else from the entry itself.
 */
export function relog(log: FoodLog, servings: number, food?: Food | null, now = new Date()): FoodLog {
  const per: Macros = food ?? {
    kcal: log.kcal / log.servings, protein_g: log.protein_g / log.servings,
    carbs_g: log.carbs_g / log.servings, fat_g: log.fat_g / log.servings,
  };
  return {
    ...log,
    name: food?.name ?? log.name,
    servings,
    kcal: Math.round(per.kcal * servings),
    protein_g: r1(per.protein_g * servings),
    carbs_g: r1(per.carbs_g * servings),
    fat_g: r1(per.fat_g * servings),
    updated_at: now.toISOString(),
  };
}

/**
 * Your usual foods, best first: how often you log them, counting double
 * those eaten around this time of day, and a little extra for the last week.
 */
export function usual(foods: readonly Food[], logs: readonly FoodLog[], today: string, hour: number, n = 8): Food[] {
  const score = new Map<string, number>();
  const since = addDays(today, -60);
  const week = addDays(today, -7);
  for (const l of logs) {
    if (!l.food_id || l.date < since) continue;
    const h = new Date(l.logged_at).getHours();
    const near = Math.min(Math.abs(h - hour), 24 - Math.abs(h - hour)) <= 2;
    score.set(l.food_id, (score.get(l.food_id) ?? 0) + 1 + (near ? 1 : 0) + (l.date >= week ? 0.5 : 0));
  }
  return foods
    .filter((f) => !f.archived && score.has(f.id))
    .sort((a, b) => score.get(b.id)! - score.get(a.id)! || a.name.localeCompare(b.name))
    .slice(0, n);
}

/** Average a day over the last 7 days (not today), counting only days with at least 3 logs. */
export function weekAverage(logs: readonly FoodLog[], today: string): (Macros & { days: number }) | null {
  const byDay = new Map<string, FoodLog[]>();
  for (const l of logs) {
    if (l.date < addDays(today, -7) || l.date >= today) continue;
    byDay.set(l.date, [...(byDay.get(l.date) ?? []), l]);
  }
  const days = [...byDay.values()].filter((d) => d.length >= 3);
  if (days.length < 3) return null;
  const t = totals(days.flat());
  return { kcal: t.kcal / days.length, protein_g: t.protein_g / days.length, carbs_g: t.carbs_g / days.length, fat_g: t.fat_g / days.length, days: days.length };
}

export type LabelFields = Partial<Macros> & { serving?: string };

/**
 * Reads a nutrition label copied as text (iPhone: open the photo, press on the
 * text, Select All, Copy). Missing calories are worked out from the macros.
 */
export function parseLabel(raw: string): LabelFields {
  // Live Text often reads a zero as the letter O ("Og").
  const text = raw.replace(/\b[Oo](?=\s?g\b)/g, '0').replace(/\s+/g, ' ');
  const grams = (re: RegExp) => {
    const m = text.match(re);
    return m ? Number(m[1]) : undefined;
  };
  const out: LabelFields = {};
  const kcal = text.match(/\bcalories\b\s*:?\s*(\d{1,4})\b/i);
  if (kcal) out.kcal = Number(kcal[1]);
  const protein = grams(/\bprotein\s*:?\s*(\d+(?:\.\d+)?)\s*g/i);
  if (protein !== undefined) out.protein_g = protein;
  const fat = grams(/\btotal\s+fat\s*:?\s*(\d+(?:\.\d+)?)\s*g/i) ?? grams(/\bfat\s*:?\s*(\d+(?:\.\d+)?)\s*g/i);
  if (fat !== undefined) out.fat_g = fat;
  const carbs = grams(/\b(?:total\s+)?carb(?:ohydrate)?s?\.?\s*:?\s*(\d+(?:\.\d+)?)\s*g/i);
  if (carbs !== undefined) out.carbs_g = carbs;
  const serving = raw.match(/serving\s+size\s*:?\s*([^\n]+)/i);
  if (serving) out.serving = serving[1].trim().replace(/\s+/g, ' ').slice(0, 60);
  if (out.kcal === undefined && (out.protein_g !== undefined || out.carbs_g !== undefined || out.fat_g !== undefined)) {
    out.kcal = Math.round(4 * (out.protein_g ?? 0) + 4 * (out.carbs_g ?? 0) + 9 * (out.fat_g ?? 0));
  }
  return out;
}

/**
 * Starting points to copy into your own list. Typical values, so each is
 * saved as an estimate until you check it against the label.
 */
export const STARTERS: Omit<Food, 'id' | 'archived' | 'updated_at'>[] = [
  { name: 'Protein bar (Costco Kirkland)', serving: '1 bar (60 g)', kcal: 190, protein_g: 21, carbs_g: 22, fat_g: 7, estimate: true },
  { name: 'Chicken wings, restaurant', serving: '6 wings, sauced', kcal: 540, protein_g: 45, carbs_g: 4, fat_g: 38, estimate: true },
  { name: 'Chicken breast, cooked', serving: '6 oz', kcal: 280, protein_g: 53, carbs_g: 0, fat_g: 6, estimate: true },
  { name: 'Eggs', serving: '1 large', kcal: 72, protein_g: 6, carbs_g: 0.4, fat_g: 5, estimate: true },
  { name: 'Greek yogurt, nonfat', serving: '1 cup', kcal: 130, protein_g: 23, carbs_g: 9, fat_g: 0, estimate: true },
  { name: 'Whey protein', serving: '1 scoop', kcal: 120, protein_g: 24, carbs_g: 3, fat_g: 1.5, estimate: true },
  { name: 'White rice, cooked', serving: '1 cup', kcal: 205, protein_g: 4, carbs_g: 45, fat_g: 0.4, estimate: true },
  { name: 'Banana', serving: '1 medium', kcal: 105, protein_g: 1.3, carbs_g: 27, fat_g: 0.4, estimate: true },
];
