import { describe, expect, it } from 'vitest';
import { slotAdvice } from '@/lib/coach';

const done = { kind: 'done' } as const;
const skip = { kind: 'skipped' } as const;
const alt = (id: string) => ({ kind: 'alt', id }) as const;

describe('slot advice', () => {
  it('offers an alternate picked 3 times running as the default', () => {
    expect(slotAdvice([alt('db'), alt('db'), alt('db'), done], false)).toEqual({ kind: 'make-default', alt: 'db', times: 3 });
    expect(slotAdvice([alt('db'), alt('db'), alt('other')], false)).toBeNull();
    expect(slotAdvice([alt('db'), alt('db')], false)).toBeNull();
  });
  it('hides an accessory after 3 skips and brings it back every fourth time', () => {
    const skips = (n: number) => Array.from({ length: n }, () => skip);
    expect(slotAdvice(skips(2), false)).toBeNull();
    expect([3, 4, 5, 6, 7, 10].map((n) => slotAdvice(skips(n), false)?.kind)).toEqual(['hidden', 'hidden', 'hidden', 'comeback', 'hidden', 'comeback']);
  });
  it('never hides a key lift, only nudges', () => {
    expect(slotAdvice([skip, skip, skip], true)).toEqual({ kind: 'nudge', times: 3 });
  });
  it('says nothing once the exercise is done again', () => {
    expect(slotAdvice([done, skip, skip, skip], false)).toBeNull();
  });
});
