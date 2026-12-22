import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { serviceClient } from '@/lib/supabase/server';

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

/**
 * The Shortcut's bearer token from Settings (the same one the Health sync uses).
 * Returns the service client and the owner's id and timezone, or a 401/500 response.
 */
export async function authenticate(request: NextRequest) {
  const match = /^Bearer\s+([A-Za-z0-9_-]{32,128})$/.exec(request.headers.get('authorization') ?? '');
  if (!match) return { error: json({ error: 'Unauthorized' }, 401) };
  const hash = createHash('sha256').update(match[1]).digest('hex');
  const sb = serviceClient();
  const { data: row, error } = await sb.from('health_tokens').select('user_id, token_hash').eq('token_hash', hash).maybeSingle();
  if (error) return { error: json({ error: 'Server error' }, 500) };
  if (!row || !timingSafeEqual(Buffer.from(row.token_hash), Buffer.from(hash))) return { error: json({ error: 'Unauthorized' }, 401) };
  const { data: settings } = await sb.from('settings').select('timezone').eq('user_id', row.user_id).maybeSingle();
  return { sb, userId: row.user_id as string, timeZone: (settings?.timezone as string | undefined) ?? 'America/Chicago' };
}
