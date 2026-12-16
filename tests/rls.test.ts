import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const OWNER = '00000000-0000-4000-8000-0000000000a1';
const OTHER = '00000000-0000-4000-8000-0000000000b2';
const SESSION = '10000000-0000-4000-8000-000000000001';
let db: PGlite;

async function as(user: string | null, sql: string) {
  await db.exec('reset role');
  await db.exec(`select set_config('request.jwt.claim.sub', '${user ?? ''}', false)`);
  await db.exec(user ? 'set role authenticated' : 'set role anon');
  try {
    if (/;\s*\S/.test(sql.trim().replace(/;\s*$/, ''))) {
      await db.exec(sql);
      return { rows: [] as Record<string, unknown>[] };
    }
    return await db.query<Record<string, unknown>>(sql);
  } finally {
    await db.exec('reset role');
  }
}

beforeAll(async () => {
  db = new PGlite();
  // Minimal stand-in for Supabase's auth schema and roles.
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant usage on schema public to anon, authenticated, service_role;
  `);
  for (const f of ['20261216000000_remove_superseded_schema.sql', '20261216000100_fitness_schema.sql', '20261217000000_flexible_workouts.sql',
    '20261217000100_active_energy.sql', '20261217000200_plan_review_and_food.sql']) {
    await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  }
});

describe('signups', () => {
  it('allow the first account and close afterwards', async () => {
    await db.exec(`insert into auth.users values ('${OWNER}', 'owner@example.com')`);
    await expect(db.exec(`insert into auth.users values ('${OTHER}', 'intruder@example.com')`)).rejects.toThrow(/Signups are closed/);
  });
});

describe('row-level security', () => {
  beforeAll(async () => {
    // A second account exists only to prove isolation.
    await db.exec('alter table auth.users disable trigger enforce_single_owner');
    await db.exec(`insert into auth.users values ('${OTHER}', 'other@example.com')`);
    await db.exec('alter table auth.users enable trigger enforce_single_owner');
    await as(OWNER, `
      insert into public.settings default values;
      insert into public.exercises (id, name, is_tracked) values ('bench-press', 'Synthetic bench', true);
      insert into public.program_days (weekday, name, kind) values (1, 'Upper A', 'lift');
      insert into public.program_exercises (id, weekday, exercise_id, position, sets, rep_min, rep_max, rest_seconds)
        values ('mon-bench', 1, 'bench-press', 1, 4, 8, 10, 120);
      insert into public.sessions (id, date, program_day_id) values ('${SESSION}', '2025-01-06', 1);
      insert into public.set_logs (client_id, session_id, program_exercise_id, performed_exercise_id, set_number, weight_lb, reps)
        values (gen_random_uuid(), '${SESSION}', 'mon-bench', 'bench-press', 1, 135, 10);
      insert into public.body_measurements (measured_at, source, weight_lb) values ('2025-01-06T13:00:00Z', 'scale', 180);
      insert into public.foods (id, name, kcal, protein_g) values (gen_random_uuid(), 'Synthetic bar', 190, 21);
      insert into public.food_logs (id, date, name, kcal) values (gen_random_uuid(), '2025-01-06', 'Synthetic bar', 190);
    `);
  });

  const tables = ['settings', 'exercises', 'program_days', 'program_exercises', 'sessions', 'set_logs', 'body_measurements', 'activity_daily', 'foods', 'food_logs'];

  it('the owner sees their rows', async () => {
    expect((await as(OWNER, 'select * from public.set_logs')).rows).toHaveLength(1);
  });

  it("another account sees none of the owner's rows", async () => {
    for (const t of tables) expect((await as(OTHER, `select * from public.${t}`)).rows, t).toHaveLength(0);
  });

  it("another account cannot write into the owner's rows", async () => {
    await expect(as(OTHER, `insert into public.sessions (id, user_id, date, program_day_id) values (gen_random_uuid(), '${OWNER}', '2025-01-07', 1)`)).rejects.toThrow(/row-level security/);
    const upd = await as(OTHER, `update public.sessions set notes = 'x' where id = '${SESSION}' returning id`);
    expect(upd.rows).toHaveLength(0);
    const del = await as(OTHER, `delete from public.body_measurements returning id`);
    expect(del.rows).toHaveLength(0);
  });

  it("another account cannot attach sets to the owner's session", async () => {
    await expect(as(OTHER, `insert into public.set_logs (client_id, session_id, program_exercise_id, performed_exercise_id, set_number, weight_lb, reps)
      values (gen_random_uuid(), '${SESSION}', 'mon-bench', 'bench-press', 2, 135, 10)`)).rejects.toThrow();
  });

  it('anonymous visitors have no access', async () => {
    for (const t of tables) await expect(as(null, `select * from public.${t}`), t).rejects.toThrow(/permission denied/);
  });

  it('duplicate (source, measured_at) readings are rejected', async () => {
    await expect(as(OWNER, `insert into public.body_measurements (measured_at, source, weight_lb) values ('2025-01-06T13:00:00Z', 'scale', 181)`)).rejects.toThrow(/duplicate/);
    const skip = await as(OWNER, `insert into public.body_measurements (measured_at, source, weight_lb) values ('2025-01-06T13:00:00Z', 'scale', 181) on conflict (user_id, source, measured_at) do nothing returning id`);
    expect(skip.rows).toHaveLength(0);
  });

  it('skeletal muscle mass can only come from the InBody', async () => {
    await expect(as(OWNER, `insert into public.body_measurements (measured_at, source, skeletal_muscle_lb) values (now(), 'scale', 80)`)).rejects.toThrow(/check/);
    await as(OWNER, `insert into public.body_measurements (measured_at, source, skeletal_muscle_lb, body_fat_pct) values (now(), 'inbody', 80, 18)`);
  });

  it('the health token hash is never readable from the browser', async () => {
    await as(OWNER, `insert into public.health_tokens (token_hash) values ('${'a'.repeat(64)}')`);
    expect((await as(OWNER, 'select created_at from public.health_tokens')).rows).toHaveLength(1);
    await expect(as(OWNER, 'select token_hash from public.health_tokens')).rejects.toThrow(/permission denied/);
    // An upsert needs to read token_hash, so the token route writes with the service role.
    await expect(as(OWNER, `insert into public.health_tokens (user_id, token_hash, created_at, last_used_at) values ('${OWNER}', '${'b'.repeat(64)}', now(), null)
      on conflict (user_id) do update set token_hash = excluded.token_hash, created_at = excluded.created_at, last_used_at = excluded.last_used_at`)).rejects.toThrow(/permission denied/);
  });

  it('health ingestion merges weight and body fat and is not callable by users', async () => {
    await expect(as(OWNER, `select public.ingest_health('${OWNER}', '[]', '[]')`)).rejects.toThrow(/permission denied/);
    await db.exec(`select public.ingest_health('${OWNER}', '[{"measured_at":"2025-02-01T13:00:00Z","weight_lb":179.5}]', '[{"date":"2025-02-01","steps":9000}]')`);
    await db.exec(`select public.ingest_health('${OWNER}', '[{"measured_at":"2025-02-01T13:00:00Z","body_fat_pct":18.9}]', '[{"date":"2025-02-01","sleep_hours":7.5}]')`);
    const m = await as(OWNER, `select weight_lb::float, body_fat_pct::float from public.body_measurements where measured_at = '2025-02-01T13:00:00Z'`);
    expect(m.rows).toEqual([{ weight_lb: 179.5, body_fat_pct: 18.9 }]);
    const a = await as(OWNER, `select steps, sleep_hours::float from public.activity_daily`);
    expect(a.rows).toEqual([{ steps: 9000, sleep_hours: 7.5 }]);
  });
});
