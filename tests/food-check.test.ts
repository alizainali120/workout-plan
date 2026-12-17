import { describe, expect, it } from 'vitest';
import { STARTERS } from '@/lib/food';
import { checkFood, reference, REFERENCE } from '@/lib/food-check';

const f = (name: string, kcal: number, protein_g: number, carbs_g = 0, fat_g = 0) => ({ name, kcal, protein_g, carbs_g, fat_g });

describe('matching a name to a typical food', () => {
  it('prefers the dish over the plain ingredient', () => {
    expect(reference('Orange Chicken (Panda)')?.name).toBe('Orange chicken');
    expect(reference('chicken fried rice')?.name).toBe('Fried rice');
    expect(reference('Steak fries')?.name).toBe('French fries');
    expect(reference('Leftover chicken')?.name).toBe('Chicken');
    expect(reference('Eggplant parm')).toBeNull();
  });
});

describe('checking a food', () => {
  it('flags orange chicken entered as 49 kcal', () => {
    expect(checkFood(f('Orange chicken', 49, 2, 5, 2)).join(' ')).toMatch(/looks low/);
  });
  it('flags chicken or beef with almost no protein', () => {
    expect(checkFood(f('Beef', 400, 3, 60, 14)).join(' ')).toMatch(/protein looks low/);
  });
  it('flags calories that do not match the macros', () => {
    expect(checkFood(f('Mystery snack', 52, 10, 50, 20)).join(' ')).toMatch(/add up to about 420/);
  });
  it('flags 0 calories except for things like water', () => {
    expect(checkFood(f('Rice', 0, 0))).toHaveLength(1);
    expect(checkFood(f('Diet coke', 0, 0))).toEqual([]);
  });
  it('passes every typical food and starter', () => {
    for (const x of [...REFERENCE, ...STARTERS]) expect(checkFood(x), x.name).toEqual([]);
  });
});
