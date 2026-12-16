/**
 * The one-line reminder the nightly Shortcut shows as a notification.
 * Empty when there is nothing worth interrupting you for.
 */
import { addDays } from './dates';

type Input = {
  today: string;
  lastWorkout: string | null;
  nextName: string;
  lastWaist: string | null;
  stepsToday: number | null;
};

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

export function reminder({ today, lastWorkout, nextName, lastWaist, stepsToday }: Input): string {
  if (!lastWorkout) return `Ready when you are. First up: ${nextName}.`;
  const idle = daysBetween(lastWorkout, today);
  if (idle >= 3) return `No workout logged in ${idle} days. Tomorrow: ${nextName}.`;
  if (lastWaist && lastWaist <= addDays(today, -14)) return 'Waist check is due. Open the app to log it.';
  if (stepsToday !== null && stepsToday < 5000) return `${stepsToday.toLocaleString('en-US')} steps today. A 15-minute walk before bed helps.`;
  return '';
}
