import { describe, expect, it } from 'vitest';
import type { Food } from '@/lib/data/types';
import { matchSpoken, parseSpoken } from '@/lib/food-match';

const food = (id: string, name: string): Food => ({ id, name, serving: '1', kcal: 100, protein_g: 10, carbs_g: 0, fat_g: 0, estimate: false, archived: false, updated_at: '' });
const foods = [
  food('egg', 'Eggs'),
  food('yog', 'Greek yogurt, nonfat'),
  food('bar', 'Protein bar (Costco Kirkland)'),
  food('whey', 'Whey protein'),
  food('rice', 'White rice, cooked'),
  food('wings', 'Chicken wings, restaurant'),
  food('breast', 'Chicken breast, cooked'),
];

describe('what you say to Siri', () => {
  it('splits items and reads amounts in words, digits and fractions', () => {
    expect(parseSpoken('I had two eggs, a greek yogurt and half a protein bar')).toEqual([
      { servings: 2, phrase: 'eggs' },
      { servings: 1, phrase: 'greek yogurt' },
      { servings: 0.5, phrase: 'protein bar' },
    ]);
    expect(parseSpoken('1.5 cups rice + whey x2')).toEqual([{ servings: 1.5, phrase: 'cups rice' }, { servings: 2, phrase: 'whey' }]);
  });
  it('matches against your own foods and reports what it could not find', () => {
    const m = matchSpoken('2 eggs and a greek yogurt and a chipotle bowl', foods);
    expect(m.map((x) => [x.item.servings, x.food?.id ?? null])).toEqual([[2, 'egg'], [1, 'yog'], [1, null]]);
  });
  it('tells similar foods apart by the words said', () => {
    expect(matchSpoken('chicken wings', foods)[0].food?.id).toBe('wings');
    expect(matchSpoken('chicken breast', foods)[0].food?.id).toBe('breast');
    expect(matchSpoken('protein bar', foods)[0].food?.id).toBe('bar');
    expect(matchSpoken('a protein shake', foods)[0].food).toBeNull();
  });
  it('prefers the food you log most when two match equally', () => {
    const m = matchSpoken('chicken', foods, new Map([['breast', 9], ['wings', 2]]));
    expect(m[0].food?.id).toBe('breast');
  });
});
