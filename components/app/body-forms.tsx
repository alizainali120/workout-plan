'use client';
import { useState } from 'react';
import { Camera, Ruler } from 'lucide-react';
import { toast } from 'sonner';
import { useData, useStore } from '@/lib/data/store';
import { addDays, daysBetween, localDateOf, todayIn } from '@/lib/dates';

const EVERY_DAYS = 14;
const SNOOZE_DAYS = 2;
const SNOOZE_KEY = 'waist-snooze-until';

/** True when the last waist entry is 2+ weeks old and the reminder is not snoozed. */
function useWaistDue(): boolean {
  const data = useData();
  const tz = data.settings.timezone;
  const today = todayIn(tz);
  const last = data.measurements
    .filter((m) => m.waist_in !== null)
    .map((m) => localDateOf(m.measured_at, tz))
    .sort()
    .at(-1);
  if (last && daysBetween(last, today) < EVERY_DAYS) return false;
  const snoozed = typeof window !== 'undefined' ? localStorage.getItem(SNOOZE_KEY) : null;
  return !snoozed || snoozed <= today;
}

/** The fortnightly waist check. Stays on the Workout screen until saved or snoozed. */
export function WaistCheckCard() {
  const data = useData();
  const store = useStore();
  const due = useWaistDue();
  const [waist, setWaist] = useState('');
  const [hidden, setHidden] = useState(false);

  const save = () => {
    const w = Number(waist);
    if (!(w > 15 && w < 70)) return void toast.error('Enter your waist in inches, for example 33.5.');
    store.saveMeasurement({
      id: crypto.randomUUID(), measured_at: new Date().toISOString(), source: 'manual', weight_lb: null, waist_in: w,
      body_fat_pct: null, skeletal_muscle_lb: null, body_fat_mass_lb: null, bmi: null,
    });
    localStorage.removeItem(SNOOZE_KEY);
    toast.success('Waist saved');
  };

  const later = () => {
    localStorage.setItem(SNOOZE_KEY, addDays(todayIn(data.settings.timezone), SNOOZE_DAYS));
    setHidden(true);
  };

  if (!due || hidden) return null;
  return (
    <section className="space-y-3 rounded-3xl border border-sky-400/30 bg-sky-400/10 p-4">
      <p className="flex items-center gap-2 font-semibold"><Ruler className="size-4 text-sky-300" /> Waist check</p>
      <p className="text-sm text-muted-foreground">Tape level at the navel, relaxed, after breathing out.</p>
      <div className="flex gap-2">
        <input
          aria-label="Waist in inches"
          inputMode="decimal"
          type="number"
          step="0.25"
          placeholder="Inches"
          value={waist}
          onChange={(e) => setWaist(e.target.value)}
          className="h-12 min-w-0 flex-1 rounded-xl border border-border bg-background px-4 text-lg outline-none focus:border-sky-300"
        />
        <button type="button" onClick={save} className="h-12 shrink-0 rounded-xl bg-sky-300 px-5 font-semibold text-black">Save</button>
      </div>
      <button type="button" onClick={later} className="text-sm text-muted-foreground">Later</button>
    </section>
  );
}

const PHOTO_KEY = 'photos-last';
const PHOTO_SNOOZE_KEY = 'photos-snooze-until';

/**
 * Every 4 weeks: a reminder to take progress photos. The photos stay on your
 * phone; the app only remembers when you last took them (on this device).
 */
export function PhotoCheckCard() {
  const data = useData();
  const today = todayIn(data.settings.timezone);
  const [hidden, setHidden] = useState(false);
  if (typeof window === 'undefined' || hidden) return null;
  const last = localStorage.getItem(PHOTO_KEY);
  const snoozed = localStorage.getItem(PHOTO_SNOOZE_KEY);
  if ((last && daysBetween(last, today) < 28) || (snoozed && snoozed > today)) return null;

  const done = () => {
    localStorage.setItem(PHOTO_KEY, today);
    setHidden(true);
    toast.success('Next reminder in 4 weeks');
  };
  const later = () => {
    localStorage.setItem(PHOTO_SNOOZE_KEY, addDays(today, SNOOZE_DAYS));
    setHidden(true);
  };

  return (
    <section className="space-y-2 rounded-3xl border border-violet-400/30 bg-violet-400/10 p-4">
      <p className="flex items-center gap-2 font-semibold"><Camera className="size-4 text-violet-300" /> Progress photos</p>
      <p className="text-sm text-muted-foreground">
        Front, side and back. Same spot, same light, in the morning before eating. Keep them in a hidden album on your phone; they never go to this app.
      </p>
      <div className="flex items-center gap-4">
        <button type="button" onClick={done} className="h-11 rounded-xl bg-violet-300 px-5 font-semibold text-black">Done</button>
        <button type="button" onClick={later} className="text-sm text-muted-foreground">Later</button>
      </div>
    </section>
  );
}
