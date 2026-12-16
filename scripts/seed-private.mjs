/**
 * Seeds the owner's InBody scans from data/private/inbody.json (git-ignored).
 * Run once after your first sign-in:  npm run seed:private
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local.
 * Safe to re-run: existing scans (same date) are skipped.
 */
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (e.g. node --env-file=.env.local ...)');

const sb = createClient(url, key, { auth: { persistSession: false } });
const { data: users, error } = await sb.auth.admin.listUsers();
if (error) throw error;
if (users.users.length !== 1) throw new Error(`Expected exactly one account, found ${users.users.length}. Sign in once first.`);
const user = users.users[0];

const scans = JSON.parse(readFileSync(new URL('../data/private/inbody.json', import.meta.url), 'utf8'));
const rows = scans.map((s) => ({
  user_id: user.id,
  // 8 am Chicago: scans are morning readings.
  measured_at: new Date(`${s.date}T08:00:00-06:00`).toISOString(),
  source: 'inbody',
  weight_lb: s.weight_lb,
  skeletal_muscle_lb: s.skeletal_muscle_lb,
  body_fat_mass_lb: s.body_fat_mass_lb,
  body_fat_pct: s.body_fat_pct,
  bmi: s.bmi,
  raw_json: { device: 'InBody270' },
}));
const { data, error: insertError } = await sb
  .from('body_measurements')
  .upsert(rows, { onConflict: 'user_id,source,measured_at', ignoreDuplicates: true })
  .select('id');
if (insertError) throw insertError;
console.log(`InBody scans: ${data.length} added, ${rows.length - data.length} already present.`);
