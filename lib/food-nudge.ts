/**
 * What a meal-time Shortcut automation should say, if anything. Runs on the
 * phone's schedule (iOS Personal Automations), not a server cron: the
 * Shortcut asks, and shows a notification only when this returns text.
 */
export type NudgeLog = { logged_at: string; kcal: number; protein_g: number };

/** Local hour (0–23.99) of an ISO time in a timezone. */
export function localHour(iso: string, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(iso));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get('hour') + get('minute') / 60;
}

const SIRI = 'Say "Hey Siri, log food", or open Food.';

/**
 * - Around lunch (11:00–16:00): nothing logged since 10:30.
 * - Around dinner (17:00–20:30): nothing logged since 16:00.
 * - Evening (20:30 on): a catch-up when the day looks incomplete
 *   (under 3 entries or under 1,200 kcal).
 * Empty otherwise, so a well-logged day stays quiet.
 */
export function foodNudge(todayLogs: readonly NudgeLog[], nowIso: string, timeZone: string): string {
  const hour = localHour(nowIso, timeZone);
  const hours = todayLogs.map((l) => localHour(l.logged_at, timeZone));
  const since = (h: number) => hours.some((x) => x >= h);
  const kcal = Math.round(todayLogs.reduce((s, l) => s + Number(l.kcal), 0));
  const protein = Math.round(todayLogs.reduce((s, l) => s + Number(l.protein_g), 0));

  if (hour >= 11 && hour < 16 && !since(10.5)) {
    return todayLogs.length ? `Nothing logged since breakfast. Had lunch? ${SIRI}` : `No food logged today yet. ${SIRI}`;
  }
  if (hour >= 17 && hour < 20.5 && !since(16)) {
    return `Dinner time: ${kcal.toLocaleString('en-US')} kcal and ${protein} g protein logged so far. ${SIRI}`;
  }
  if (hour >= 20.5 && (todayLogs.length < 3 || kcal < 1200)) {
    return todayLogs.length
      ? `Today so far: ${kcal.toLocaleString('en-US')} kcal, ${protein} g protein from ${todayLogs.length} ${todayLogs.length === 1 ? 'entry' : 'entries'}. Missed anything? Open Food to catch up.`
      : 'Nothing logged today. Open Food to catch up in a few taps.';
  }
  return '';
}
