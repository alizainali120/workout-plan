import { describe, expect, it } from 'vitest';
import type { AppData, SessionRecord } from '@/lib/data/types';
import { cardioKcal, sessionKcal } from '@/lib/energy';
import { parseHealthPayload } from '@/lib/health/parse';
import { reminder } from '@/lib/notify';

const base = { today: '2026-12-16', nextName: 'Upper A', lastWaist: '2026-12-10', stepsToday: 9000 };

describe('nightly reminder', () => {
  it('nudges after 3 days without a workout, naming tomorrow', () => {
    expect(reminder({ ...base, lastWorkout: '2026-12-13' })).toBe('No workout logged in 3 days. Tomorrow: Upper A.');
    expect(reminder({ ...base, lastWorkout: '2026-12-15' })).toBe('');
  });
  it('then the waist check, then low steps', () => {
    expect(reminder({ ...base, lastWorkout: '2026-12-15', lastWaist: '2026-12-01' })).toMatch(/Waist check/);
    expect(reminder({ ...base, lastWorkout: '2026-12-15', stepsToday: 3200 })).toBe('3,200 steps today. A 15-minute walk before bed helps.');
  });
});

describe('calorie estimates', () => {
  it('scales a walk with incline and speed', () => {
    const flat = cardioKcal('walk', { kind: 'walk', minutes: 30, incline: 0, mph: 3 }, 80);
    const steep = cardioKcal('walk', { kind: 'walk', minutes: 30, incline: 10, mph: 3 }, 80);
    expect(flat).toBeGreaterThan(80);
    expect(steep).toBeGreaterThan(flat * 1.8);
  });
  it('adds lifting time and logged cardio for a session', () => {
    const s = {
      id: 's', date: '2026-12-16', program_day_id: 1, started_at: '2026-12-16T12:00:00Z', finished_at: '2026-12-16T13:00:00Z',
      checklist: { 'log:cardio:swim': { kind: 'other', minutes: 20 } },
    } as unknown as SessionRecord;
    const data = { sessions: [s], sets: [{ session_id: 's' }], measurements: [] } as unknown as AppData;
    // 60 min lifting at MET 5 + 20 min swim at MET 7, 82 kg.
    expect(sessionKcal(data, s)).toBe(Math.round(5 * 81.648 + 7 * 81.648 * (20 / 60)));
  });
});

describe('active energy from the Shortcut', () => {
  it('reads active_kcal into today', () => {
    const r = parseHealthPayload({ active_kcal: '612.4 kcal', steps: 8000 }, 'America/Chicago', new Date('2026-12-16T20:00:00Z'));
    expect(r.activity).toEqual([{ date: '2026-12-16', steps: 8000, active_kcal: 612 }]);
  });
});
