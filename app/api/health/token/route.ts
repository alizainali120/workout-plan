import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { userClient } from '@/lib/supabase/server';

/** Creates (or replaces) the Health Auto Export bearer token. Only its hash is stored. */
export async function POST() {
  const supabase = await userClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });

  const token = randomBytes(32).toString('base64url');
  const token_hash = createHash('sha256').update(token).digest('hex');
  const { error } = await supabase
    .from('health_tokens')
    .upsert({ user_id: user.id, token_hash, created_at: new Date().toISOString(), last_used_at: null }, { onConflict: 'user_id' });
  if (error) return NextResponse.json({ error: 'Could not save the token' }, { status: 500 });

  return NextResponse.json({ token }, { headers: { 'Cache-Control': 'no-store' } });
}
