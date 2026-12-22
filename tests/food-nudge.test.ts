import { describe, expect, it } from 'vitest';
import { foodNudge } from '@/lib/food-nudge';

const tz = 'America/Chicago';
// Dec 22, 2026 in Chicago is UTC-6.
const at = (hhmm: string) => `2026-12-22T${hhmm}:00-06:00`;
const log = (hhmm: string, kcal = 400, protein_g = 30) => ({ logged_at: new Date(at(hhmm)).toISOString(), kcal, protein_g });

describe('meal-time nudges', () => {
  it('asks about lunch only when nothing was logged since mid-morning', () => {
    expect(foodNudge([], at('13:30'), tz)).toMatch(/No food logged today/);
    expect(foodNudge([log('08:00')], at('13:30'), tz)).toMatch(/Had lunch\?/);
    expect(foodNudge([log('08:00'), log('12:15')], at('13:30'), tz)).toBe('');
  });
  it('asks about dinner with the day so far', () => {
    expect(foodNudge([log('08:00', 300, 20), log('12:30', 600, 40)], at('19:30'), tz)).toBe('Dinner time: 900 kcal and 60 g protein logged so far. Say "Hey Siri, log food", or open Food.');
    expect(foodNudge([log('18:45')], at('19:30'), tz)).toBe('');
  });
  it('offers an evening catch-up only for a thin day', () => {
    expect(foodNudge([log('08:00'), log('19:00')], at('21:30'), tz)).toMatch(/Today so far: 800 kcal, 60 g protein from 2 entries/);
    expect(foodNudge([log('08:00', 500), log('13:00', 700), log('19:00', 800)], at('21:30'), tz)).toBe('');
  });
  it('stays quiet in the morning and mid-afternoon gaps', () => {
    expect(foodNudge([], at('09:00'), tz)).toBe('');
    expect(foodNudge([], at('16:30'), tz)).toBe('');
  });
});
