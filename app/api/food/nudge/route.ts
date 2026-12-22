import type { NextRequest } from 'next/server';
import { localDateOf } from '@/lib/dates';
import { foodNudge } from '@/lib/food-nudge';
import { authenticate, json } from '@/lib/server/token-auth';

/**
 * Meal-time check for an iPhone Shortcut automation (around 1:30 PM, 7:30 PM
 * and 9:30 PM). Answers { message }; the Shortcut shows a notification only
 * when message is not empty. Works with the phone locked: it reads no Health data.
 */
async function handle(request: NextRequest) {
  const auth = await authenticate(request);
  if ('error' in auth) return auth.error;
  const { sb, userId, timeZone } = auth;
  const now = new Date().toISOString();
  const { data, error } = await sb.from('food_logs').select('logged_at, kcal, protein_g').eq('user_id', userId).eq('date', localDateOf(now, timeZone));
  if (error) return json({ message: '' }, 500);
  return json({ message: foodNudge(data ?? [], now, timeZone) });
}

export const GET = handle;
export const POST = handle;
