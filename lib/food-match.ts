/**
 * Turns what you say to Siri ("two eggs and a greek yogurt") into foods from
 * your own list, without AI: split into items, read the amount, then match
 * the words against your saved food names. Anything without a confident match
 * is reported back rather than guessed.
 */
import type { Food } from './data/types';

export type SpokenItem = { servings: number; phrase: string };
export type Match = { item: SpokenItem; food: Food | null };

const WORD_NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, single: 1, two: 2, double: 2, couple: 2, three: 3, triple: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  half: 0.5, quarter: 0.25,
};
const FILLER = new Set(['i', 'had', 'ate', 'have', 'log', 'logged', 'just', 'some', 'of', 'the', 'my', 'for', 'breakfast', 'lunch', 'dinner', 'snack', 'please', 'serving', 'servings', 'x']);

/** Words that start a sentence rather than name a food. */
const LEAD = new Set(['i', 'had', 'ate', 'have', 'log', 'logged', 'just', 'some', 'of', 'the', 'my']);

/** "1/2", "½", "1.5", "2x" → number. */
function readNumber(token: string): number | null {
  const t = token.replace(/x$/, '');
  if (t === '½') return 0.5;
  if (t === '¼') return 0.25;
  const frac = /^(\d+)\/(\d+)$/.exec(t);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  return WORD_NUMBERS[t] ?? null;
}

export function parseSpoken(text: string): SpokenItem[] {
  return text
    .toLowerCase()
    .replace(/(?<!\d)\.|\.(?!\d)|[!?]/g, ' ') // sentence stops, but not the point in 1.5
    .split(/,|;|\+|&|\n|\band\b|\bwith\b|\bplus\b/)
    .map((part) => {
      const ws = part.trim().split(/\s+/).filter(Boolean);
      while (ws.length && LEAD.has(ws[0])) ws.shift();
      return ws;
    })
    .filter((words) => words.length)
    .map((words) => {
      let servings = 1;
      const rest: string[] = [];
      let readAmount = false;
      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        const n = readNumber(w);
        // "a half" / "half a" / "a couple of" → the number word wins over "a".
        if (n !== null && !readAmount) {
          servings = n;
          readAmount = !(w === 'a' || w === 'an') || readNumber(words[i + 1] ?? '') === null;
          continue;
        }
        if (n !== null && readAmount && (w === 'a' || w === 'an')) continue;
        if (/^x\d+$/.test(w)) { servings = Number(w.slice(1)); continue; }
        rest.push(w);
      }
      while (rest.length && LEAD.has(rest[0])) rest.shift();
      return { servings: Math.min(Math.max(servings, 0.25), 20), phrase: rest.join(' ') };
    })
    .filter((it) => it.phrase.length > 0);
}

const stem = (w: string) => (w.length > 3 && w.endsWith('es') && !w.endsWith('ses') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);
export const words = (s: string) =>
  s.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w && !FILLER.has(w)).map(stem);

/**
 * How well a spoken phrase names a food, 0 to 1: the share of the phrase's
 * words found in the food's name, nudged by how much of the name was said.
 */
export function score(phrase: string, foodName: string): number {
  const said = words(phrase);
  const name = new Set(words(foodName));
  if (!said.length || !name.size) return 0;
  const hit = said.filter((w) => name.has(w)).length;
  return (hit / said.length) * 0.8 + (hit / name.size) * 0.2;
}

/** Best food for each item; usage counts break ties toward what you eat most. */
export function matchSpoken(text: string, foods: readonly Food[], usage: ReadonlyMap<string, number> = new Map()): Match[] {
  const live = foods.filter((f) => !f.archived);
  return parseSpoken(text).map((item) => {
    let best: Food | null = null;
    let bestScore = 0;
    for (const f of live) {
      const s = score(item.phrase, f.name) + Math.min(usage.get(f.id) ?? 0, 20) * 0.001;
      if (s > bestScore) { best = f; bestScore = s; }
    }
    return { item, food: bestScore >= 0.6 ? best : null };
  });
}
