import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { addDays, localDateOf } from '@/lib/dates';
import type { AppData } from '@/lib/data/types';
import { parseHealthPayload } from '@/lib/health/parse';
import { reminder } from '@/lib/notify';
import { recommend } from '@/lib/rotation';
import { serviceClient } from '@/lib/supabase/server';

const MAX_BYTES = 5 * 1024 * 1024;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

/**
 * Apple Shortcut (flat JSON) or Health Auto Export (REST API) → this endpoint.
 * Authorization: Bearer <token from Settings>.
 */
export async function POST(request: NextRequest) {
  const auth = request.headers.get('authorization') ?? '';
  const match = /^Bearer\s+([A-Za-z0-9_-]{32,128})$/.exec(auth);
  if (!match) return json({ error: 'Unauthorized' }, 401);

  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > MAX_BYTES) return json({ error: 'Payload too large' }, 413);

  const hash = createHash('sha256').update(match[1]).digest('hex');
  const sb = serviceClient();
  const { data: tokenRow, error: tokenError } = await sb.from('health_tokens').select('user_id, token_hash').eq('token_hash', hash).maybeSingle();
  if (tokenError) return json({ error: 'Server error' }, 500);
  if (!tokenRow || !timingSafeEqual(Buffer.from(tokenRow.token_hash), Buffer.from(hash))) return json({ error: 'Unauthorized' }, 401);

  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BYTES) return json({ error: 'Payload too large' }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }

  const { data: settings } = await sb.from('settings').select('timezone').eq('user_id', tokenRow.user_id).maybeSingle();
  let parsed;
  try {
    parsed = parseHealthPayload(body, settings?.timezone ?? 'America/Chicago');
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Invalid payload' }, 400);
  }

  // A Shortcut may send an approximate time for a reading that is already
  // stored; skip any reading with the same values within a day of it.
  const fresh = [];
  for (const m of parsed.measurements) {
    if (m.weight_lb === undefined) { fresh.push(m); continue; }
    const t = Date.parse(m.measured_at);
    const { data: near } = await sb.from('body_measurements')
      .select('measured_at, weight_lb, body_fat_pct')
      .eq('user_id', tokenRow.user_id).eq('source', 'scale')
      .gte('measured_at', new Date(t - 86_400_000).toISOString())
      .lte('measured_at', new Date(t + 86_400_000).toISOString());
    const same = (near ?? []).some((r) => Date.parse(r.measured_at) !== t && Number(r.weight_lb) === m.weight_lb
      && (m.body_fat_pct === undefined || r.body_fat_pct === null || Number(r.body_fat_pct) === m.body_fat_pct));
    if (!same) fresh.push(m);
  }

  // Steps and active energy only grow during a day. A run while the phone is
  // locked sees only what was recorded since locking, so never lower a total.
  const dates = parsed.activity.map((a) => a.date);
  if (dates.length) {
    const { data: stored } = await sb.from('activity_daily').select('*').eq('user_id', tokenRow.user_id).in('date', dates);
    for (const a of parsed.activity) {
      const old = (stored ?? []).find((r) => r.date === a.date) as { steps?: number | null; active_kcal?: number | null } | undefined;
      if (a.steps !== undefined && (old?.steps ?? 0) > a.steps) a.steps = old!.steps!;
      if (a.active_kcal !== undefined && Number(old?.active_kcal ?? 0) > a.active_kcal) a.active_kcal = Number(old!.active_kcal);
    }
  }

  const { data: counts, error } = await sb.rpc('ingest_health', {
    p_user: tokenRow.user_id,
    p_measurements: fresh,
    p_activity: parsed.activity,
  });
  if (error) return json({ error: 'Could not save' }, 500);

  // Active calories are written separately so older databases still accept the rest.
  const errors = parsed.errors.slice(0, 20);
  for (const a of parsed.activity) {
    if (a.active_kcal === undefined) continue;
    const { error: kcalError } = await sb.from('activity_daily')
      .upsert({ user_id: tokenRow.user_id, date: a.date, active_kcal: a.active_kcal }, { onConflict: 'user_id,date' });
    if (kcalError) errors.push('active_kcal: not saved (run the latest database migration)');
  }

  // Reminders only in the afternoon and early evening (noon to 8 PM local), so the
  // late sync that saves the day's full totals stays silent.
  let message = '';
  const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: settings?.timezone ?? 'America/Chicago' }).format(new Date()));
  if (hour >= 12 && hour < 20) try {
    message = await nightlyReminder(sb, tokenRow.user_id, settings?.timezone ?? 'America/Chicago', parsed.activity);
  } catch {
    // A reminder is optional; the data is already saved.
  }

  return json({ ok: true, saved: counts, skipped: parsed.skipped, errors, message });
}

async function nightlyReminder(sb: ReturnType<typeof serviceClient>, userId: string, tz: string, activity: { date: string; steps?: number }[]) {
  const today = localDateOf(new Date().toISOString(), tz);
  const [{ data: sessions }, { data: days }, { data: waist }] = await Promise.all([
    sb.from('sessions').select('id, date, program_day_id, started_at, finished_at, is_trainer_session, checklist')
      .eq('user_id', userId).gte('date', addDays(today, -60)),
    sb.from('program_days').select('weekday, name').eq('user_id', userId),
    sb.from('body_measurements').select('measured_at').eq('user_id', userId).eq('source', 'manual')
      .not('waist_in', 'is', null).order('measured_at', { ascending: false }).limit(1),
  ]);
  const ids = (sessions ?? []).map((s) => s.id);
  const { data: sets } = ids.length
    ? await sb.from('set_logs').select('session_id').eq('user_id', userId).in('session_id', ids)
    : { data: [] as { session_id: string }[] };
  const data = { sessions: sessions ?? [], sets: sets ?? [] } as unknown as AppData;
  const withSets = new Set((sets ?? []).map((s) => s.session_id));
  const done = (sessions ?? []).filter((s) => s.finished_at || withSets.has(s.id)).map((s) => s.date as string).sort();
  const next = recommend(data, addDays(today, 1));
  return reminder({
    today,
    lastWorkout: done.at(-1) ?? null,
    nextName: (days ?? []).find((d) => d.weekday === next)?.name ?? 'your next workout',
    lastWaist: waist?.[0] ? localDateOf(waist[0].measured_at, tz) : null,
    stepsToday: activity.find((a) => a.date === today)?.steps ?? null,
  });
}
