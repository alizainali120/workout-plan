import type { Macros } from './food';

/**
 * Typical values for common foods, used to sanity-check what you enter and to
 * offer a starting point. Approximate, so anything filled from here is saved
 * as an estimate.
 *
 * `lo`–`hi` is the plausible range of calories for one serving, wide on
 * purpose because a serving might be one piece or a plate. `minProteinPct` is
 * the least share of calories that should come from protein (meats).
 *
 * Order matters: the first entry whose words all appear in the name wins, so
 * dishes come before the plain ingredients they contain.
 */
export type RefFood = Macros & {
  name: string;
  serving: string;
  match: string[][];
  lo: number;
  hi: number;
  minProteinPct?: number;
};

export const REFERENCE: RefFood[] = [
  { name: 'Orange chicken', serving: '1 cup', kcal: 490, protein_g: 25, carbs_g: 51, fat_g: 21, match: [['orange', 'chicken']], lo: 200, hi: 1100, minProteinPct: 10 },
  { name: 'General Tso’s or sesame chicken', serving: '1 cup', kcal: 450, protein_g: 22, carbs_g: 42, fat_g: 21, match: [['general', 'tso'], ['sesame', 'chicken'], ['kung', 'pao']], lo: 200, hi: 1100, minProteinPct: 10 },
  { name: 'Fried rice', serving: '1 cup', kcal: 240, protein_g: 7, carbs_g: 35, fat_g: 8, match: [['fried', 'rice']], lo: 120, hi: 900 },
  { name: 'Lo mein or chow mein', serving: '1 cup', kcal: 300, protein_g: 10, carbs_g: 40, fat_g: 11, match: [['lo', 'mein'], ['chow', 'mein']], lo: 150, hi: 1000 },
  { name: 'Chicken wings', serving: '6 wings, sauced', kcal: 540, protein_g: 45, carbs_g: 4, fat_g: 38, match: [['wing']], lo: 150, hi: 1500, minProteinPct: 20 },
  { name: 'Fried chicken', serving: '1 piece', kcal: 360, protein_g: 34, carbs_g: 13, fat_g: 19, match: [['fried', 'chicken'], ['crispy', 'chicken'], ['tender'], ['nugget']], lo: 80, hi: 1400, minProteinPct: 15 },
  { name: 'French fries', serving: '1 medium', kcal: 365, protein_g: 4, carbs_g: 48, fat_g: 17, match: [['fries'], ['french', 'fry']], lo: 150, hi: 1200 },
  { name: 'Salad', serving: '1 bowl', kcal: 350, protein_g: 10, carbs_g: 20, fat_g: 25, match: [['salad']], lo: 30, hi: 1300 },
  { name: 'Soup', serving: '1 cup', kcal: 150, protein_g: 8, carbs_g: 15, fat_g: 6, match: [['soup']], lo: 40, hi: 800 },
  { name: 'Burrito', serving: '1 large', kcal: 800, protein_g: 38, carbs_g: 95, fat_g: 30, match: [['burrito']], lo: 300, hi: 1600, minProteinPct: 10 },
  { name: 'Burger', serving: '1 burger', kcal: 550, protein_g: 30, carbs_g: 40, fat_g: 30, match: [['burger'], ['cheeseburger'], ['hamburger']], lo: 250, hi: 1600, minProteinPct: 12 },
  { name: 'Pizza', serving: '1 slice', kcal: 285, protein_g: 12, carbs_g: 36, fat_g: 10, match: [['pizza']], lo: 150, hi: 2500 },
  { name: 'Chicken breast, cooked', serving: '6 oz', kcal: 280, protein_g: 53, carbs_g: 0, fat_g: 7, match: [['chicken', 'breast'], ['grilled', 'chicken']], lo: 80, hi: 700, minProteinPct: 50 },
  { name: 'Chicken thigh, cooked', serving: '1 thigh', kcal: 210, protein_g: 26, carbs_g: 0, fat_g: 11, match: [['chicken', 'thigh']], lo: 100, hi: 800, minProteinPct: 30 },
  { name: 'Jerky', serving: '1 oz', kcal: 80, protein_g: 13, carbs_g: 3, fat_g: 1, match: [['jerky']], lo: 40, hi: 500, minProteinPct: 40 },
  { name: 'Steak', serving: '8 oz, cooked', kcal: 480, protein_g: 68, carbs_g: 0, fat_g: 22, match: [['steak'], ['sirloin'], ['ribeye']], lo: 150, hi: 1500, minProteinPct: 25 },
  { name: 'Ground beef, 80/20, cooked', serving: '4 oz', kcal: 290, protein_g: 28, carbs_g: 0, fat_g: 19, match: [['ground', 'beef']], lo: 120, hi: 900, minProteinPct: 25 },
  { name: 'Salmon, cooked', serving: '6 oz', kcal: 350, protein_g: 38, carbs_g: 0, fat_g: 21, match: [['salmon']], lo: 120, hi: 900, minProteinPct: 30 },
  { name: 'Tuna, canned in water', serving: '1 can', kcal: 120, protein_g: 26, carbs_g: 0, fat_g: 1, match: [['tuna']], lo: 60, hi: 600, minProteinPct: 30 },
  { name: 'White rice, cooked', serving: '1 cup', kcal: 205, protein_g: 4, carbs_g: 45, fat_g: 0.4, match: [['rice']], lo: 100, hi: 800 },
  { name: 'Pasta, cooked', serving: '1 cup', kcal: 220, protein_g: 8, carbs_g: 43, fat_g: 1.3, match: [['pasta'], ['spaghetti'], ['noodle']], lo: 100, hi: 1200 },
  { name: 'Bread', serving: '1 slice', kcal: 80, protein_g: 3, carbs_g: 14, fat_g: 1, match: [['bread'], ['toast']], lo: 50, hi: 500 },
  { name: 'Oats', serving: '1/2 cup dry', kcal: 150, protein_g: 5, carbs_g: 27, fat_g: 3, match: [['oat'], ['oatmeal']], lo: 80, hi: 600 },
  { name: 'Eggs', serving: '1 large', kcal: 72, protein_g: 6, carbs_g: 0.4, fat_g: 5, match: [['egg']], lo: 50, hi: 700, minProteinPct: 25 },
  { name: 'Greek yogurt', serving: '1 cup, nonfat', kcal: 130, protein_g: 23, carbs_g: 9, fat_g: 0, match: [['greek', 'yogurt']], lo: 60, hi: 450, minProteinPct: 20 },
  { name: 'Whey protein', serving: '1 scoop', kcal: 120, protein_g: 24, carbs_g: 3, fat_g: 1.5, match: [['whey'], ['protein', 'shake'], ['protein', 'powder']], lo: 80, hi: 600, minProteinPct: 35 },
  { name: 'Protein bar', serving: '1 bar', kcal: 200, protein_g: 20, carbs_g: 22, fat_g: 7, match: [['protein', 'bar']], lo: 130, hi: 450, minProteinPct: 20 },
  { name: 'Banana', serving: '1 medium', kcal: 105, protein_g: 1.3, carbs_g: 27, fat_g: 0.4, match: [['banana']], lo: 40, hi: 300 },
  { name: 'Apple', serving: '1 medium', kcal: 95, protein_g: 0.5, carbs_g: 25, fat_g: 0.3, match: [['apple']], lo: 40, hi: 300 },
  { name: 'Milk, 2%', serving: '1 cup', kcal: 120, protein_g: 8, carbs_g: 12, fat_g: 5, match: [['milk']], lo: 60, hi: 500 },
  { name: 'Avocado', serving: '1 whole', kcal: 240, protein_g: 3, carbs_g: 13, fat_g: 22, match: [['avocado']], lo: 80, hi: 500 },
  { name: 'Chicken', serving: '6 oz, cooked', kcal: 300, protein_g: 45, carbs_g: 0, fat_g: 12, match: [['chicken']], lo: 80, hi: 1400, minProteinPct: 15 },
  { name: 'Beef', serving: '6 oz, cooked', kcal: 400, protein_g: 45, carbs_g: 0, fat_g: 24, match: [['beef']], lo: 100, hi: 1500, minProteinPct: 15 },
];

const ZERO_CAL = /\b(water|diet|zero|black coffee|coffee, black|tea|seltzer|sparkling)\b/i;

const words = (s: string) => s.toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
/** A word in the name matches a pattern word, allowing a plural. */
const has = (tokens: string[], w: string) => tokens.some((t) => t === w || t === `${w}s` || t === `${w}es`);

/** The typical food this name looks like, if any. */
export function reference(name: string): RefFood | null {
  const tokens = words(name);
  return REFERENCE.find((r) => r.match.some((m) => m.every((w) => has(tokens, w)))) ?? null;
}

const r = (n: number) => Math.round(n);

/** Things that look off about a food, in plain words; empty when it looks fine. */
export function checkFood(f: { name: string } & Macros): string[] {
  const out: string[] = [];
  const ref = reference(f.name);

  if (f.kcal === 0) {
    if (!ZERO_CAL.test(f.name)) out.push('0 calories? That is only right for things like water or black coffee.');
    return out;
  }

  const fromMacros = 4 * f.protein_g + 4 * f.carbs_g + 9 * f.fat_g;
  if (fromMacros > 0 && Math.abs(f.kcal - fromMacros) > Math.max(40, 0.25 * Math.max(f.kcal, fromMacros))) {
    out.push(`The macros add up to about ${r(fromMacros)} kcal, but calories say ${r(f.kcal)}.`);
  }

  if (ref) {
    const typical = `${ref.name} is usually about ${ref.kcal} kcal for ${ref.serving}`;
    if (f.kcal < ref.lo) out.push(`${typical}. ${r(f.kcal)} kcal looks low. Check the number and the serving.`);
    else if (f.kcal > ref.hi) out.push(`${typical}. ${r(f.kcal)} kcal looks high. Check the number and the serving.`);
    if (ref.minProteinPct && (4 * f.protein_g) / f.kcal * 100 < ref.minProteinPct) {
      out.push(`${r(f.protein_g)} g protein looks low for ${ref.name.toLowerCase()}. It is usually about ${ref.protein_g} g for ${ref.serving}.`);
    }
  }
  return out;
}
