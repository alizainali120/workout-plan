/**
 * Rough calorie estimates for motivation, not accounting. Uses METs
 * (kcal ≈ MET × kg × hours) and the ACSM walking/running equations when
 * incline and speed are logged.
 */
import type { AppData, CardioLog, SessionRecord } from './data/types';

const MET: Record<string, number> = {
  'cardio:bike': 7, 'cardio:rower': 7, 'cardio:stairs': 9, 'cardio:swim': 7, 'cardio:walk': 3.5,
  hiit: 8, cindy: 8, other: 6,
};

/** Latest scale weight in kg, or 82 kg (180 lb) before the first weigh-in. */
export function bodyKg(data: AppData): number {
  const last = [...data.measurements].filter((m) => m.weight_lb).sort((a, b) => b.measured_at.localeCompare(a.measured_at))[0];
  return (last?.weight_lb ?? 180) * 0.4536;
}

/** kcal per minute for a cardio log. */
function perMinute(itemId: string, log: CardioLog, kg: number): number {
  const mph = log.mph ? Number(log.mph) : 0;
  const grade = log.incline ? Number(log.incline) / 100 : 0;
  const mPerMin = mph * 26.82;
  let met: number;
  if (log.kind === 'walk' && mph) met = (0.1 * mPerMin + 1.8 * mPerMin * grade + 3.5) / 3.5;
  else if (log.kind === 'walk') met = 4.5;
  else if (log.kind === 'run' && mph) met = (0.2 * mPerMin + 0.9 * mPerMin * grade + 3.5) / 3.5;
  else if (log.kind === 'run') met = 9;
  else if (log.kind === 'hiit') met = MET.hiit;
  else met = MET[itemId] ?? MET.other;
  return (met * kg) / 60;
}

export function cardioKcal(itemId: string, log: CardioLog, kg: number): number {
  return Math.round((Number(log.minutes) || 0) * perMinute(itemId, log, kg));
}

/** Estimated kcal for one session: lifting time plus any logged cardio. */
export function sessionKcal(data: AppData, s: SessionRecord): number {
  const kg = bodyKg(data);
  let kcal = 0;
  const sets = data.sets.filter((x) => x.session_id === s.id).length;
  if (sets) {
    const span = s.finished_at ? (Date.parse(s.finished_at) - Date.parse(s.started_at)) / 60000 : 0;
    const minutes = span > 10 && span < 150 ? span : sets * 2.5;
    kcal += 5 * kg * (minutes / 60);
  }
  for (const [k, v] of Object.entries(s.checklist)) {
    if (k.startsWith('log:') && v && typeof v === 'object') kcal += cardioKcal(k.slice(4), v, kg);
  }
  return Math.round(kcal);
}

/** Estimated kcal from everything logged on a date. */
export function dayKcal(data: AppData, date: string): number {
  return data.sessions.filter((s) => s.date === date).reduce((sum, s) => sum + sessionKcal(data, s), 0);
}
