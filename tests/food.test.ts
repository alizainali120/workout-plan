import { describe, expect, it } from 'vitest';
import type { Food, FoodLog } from '@/lib/data/types';
import { logFrom, parseLabel, relog, totals, usual, weekAverage } from '@/lib/food';

// Synthetic foods and logs only.
const food = (id: string, name: string, kcal = 100, protein_g = 10): Food => ({
  id, name, serving: '1', kcal, protein_g, carbs_g: 5, fat_g: 3, estimate: false, archived: false, updated_at: '',
});
/** Logged at a local hour of the day. */
const log = (f: Food, date: string, hour = 12): FoodLog => {
  const [y, m, d] = date.split('-').map(Number);
  return { ...logFrom(f, 1, date), logged_at: new Date(y, m - 1, d, hour).toISOString() };
};

describe('label text', () => {
  it('reads a US nutrition facts panel copied with Live Text', () => {
    const text = `Nutrition Facts
1 servings per container
Serving size 1 Bar (60g)
Amount per serving
Calories
190
% Daily Value*
Total Fat 7g 9%
Saturated Fat 3.5g 18%
Trans Fat Og
Cholesterol 5mg 2%
Sodium 200mg 9%
Total Carbohydrate 22g 8%
Dietary Fiber 9g 32%
Total Sugars 1g
Protein 21g`;
    expect(parseLabel(text)).toEqual({ kcal: 190, fat_g: 7, carbs_g: 22, protein_g: 21, serving: '1 Bar (60g)' });
  });
  it('works out calories from macros when they are missing', () => {
    expect(parseLabel('Total Fat 10g Total Carb. 20g Protein 30g')).toMatchObject({ kcal: 290, carbs_g: 20 });
  });
  it('returns nothing for unrelated text', () => {
    expect(parseLabel('hello')).toEqual({});
  });
});

describe('logging', () => {
  it('copies totals for the servings eaten', () => {
    const l = logFrom(food('a', 'Bar', 190, 21), 1.5, '2026-12-16');
    expect(l).toMatchObject({ kcal: 285, protein_g: 31.5, servings: 1.5, name: 'Bar' });
    expect(totals([l, l]).kcal).toBe(570);
  });
  it('suggests what you log most, and what you eat around now', () => {
    const bar = food('bar', 'Bar');
    const eggs = food('eggs', 'Eggs');
    const rice = food('rice', 'Rice');
    const logs = [log(bar, '2026-12-14', 13), log(bar, '2026-12-15', 13), log(eggs, '2026-12-15', 8)];
    expect(usual([rice, eggs, bar], logs, '2026-12-16', 20).map((f) => f.id)).toEqual(['bar', 'eggs']);
    expect(usual([rice, eggs, bar], [...logs, log(eggs, '2026-12-10', 8)], '2026-12-16', 8)[0].id).toBe('eggs');
  });
  it('averages only days with real logging', () => {
    const f = food('a', 'A', 800, 50);
    const days = ['2026-12-13', '2026-12-14', '2026-12-15'];
    expect(weekAverage(days.flatMap((d) => [log(f, d), log(f, d)]), '2026-12-16')).toBeNull();
    const avg = weekAverage(days.flatMap((d) => [log(f, d), log(f, d), log(f, d)]), '2026-12-16');
    expect(avg).toMatchObject({ kcal: 2400, protein_g: 150, days: 3 });
  });
});

describe('editing a logged entry', () => {
  it('changes servings using the entry’s own per-serving numbers', () => {
    const l = logFrom(food('a', 'Orange chicken', 490, 25), 1, '2026-12-16');
    const two = relog(l, 2);
    expect(two).toMatchObject({ id: l.id, servings: 2, kcal: 980, protein_g: 50, carbs_g: 10, fat_g: 6 });
    expect(relog(two, 1.5)).toMatchObject({ kcal: 735, protein_g: 37.5 });
  });

  it('picks up a corrected food', () => {
    const l = logFrom(food('a', 'Orange chiken', 49, 2), 2, '2026-12-16');
    const fixed = relog(l, l.servings, food('a', 'Orange chicken', 490, 25));
    expect(fixed).toMatchObject({ name: 'Orange chicken', servings: 2, kcal: 980, protein_g: 50 });
  });
});
