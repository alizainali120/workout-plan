import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { parseHealthPayload } from '@/lib/health/parse';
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

  const { data: counts, error } = await sb.rpc('ingest_health', {
    p_user: tokenRow.user_id,
    p_measurements: fresh,
    p_activity: parsed.activity,
  });
  if (error) return json({ error: 'Could not save' }, 500);

  return json({ ok: true, saved: counts, skipped: parsed.skipped, errors: parsed.errors.slice(0, 20) });
}
