# Form: private fitness tracker

A single-user, mobile-first workout tracker (installable PWA) for a 5-day lean-and-cut program. It opens to today's session, logs a whole workout offline in about 10 taps, and charts body weight, waist, InBody scans and four tracked lifts toward a target date.

Stack: Next.js 16 (App Router), TypeScript, Tailwind CSS 4, shadcn/ui, Recharts, Supabase (Postgres + Auth), Vercel.

## What it does

- **Today:** the day's exercises with sets × rep range, last session's numbers and a suggested weight. Tick sets with thumb-sized steppers, or finish a non-tracked lift with **Same as last time**. The four tracked lifts (bench, squat, lat pulldown, good morning / Romanian deadlift) need their sets logged before you can finish. It also has a rest timer that survives a locked phone, **Swap** to an alternate, abs and finisher checklists, trainer-led sessions and notes.
- **Progression:** double progression. When every set hits the top of the range with good form, it suggests +5 lb (+2.5 lb for raises, reverse fly, curls and dumbbells). After two sessions in a row of falling reps it suggests a 5–10% drop. Otherwise it holds. Suggestions are prefilled and editable; nothing changes silently. Loads are total pounds including the bar (dumbbells: the number on one dumbbell).
- **Schedule:** week 1 is the week of your first logged workout. Romanian deadlift replaces good morning in week 3, kettlebell swings join Saturday HIIT in week 5, and hip thrust replaces glute bridge in week 7. **Travel mode** (Settings) swaps every lift for a dumbbell or bodyweight version and makes cardio and abs equipment-free.
- **Workout:** today's session with last time's numbers and the next suggested weight, sessions done this week, and a Monday weigh-in prompt.
- **Progress:** scale weight with a 7-day average, waist, InBody body fat and skeletal muscle (always separate from the home scale), tracked-lift top sets, and steps and sleep from Apple Health.
- **Offline:** the app shell is cached by a service worker. Data and pending writes live in IndexedDB per account. Writes are idempotent (client-generated ids), so reconnecting never duplicates a set.

## Run locally

Requires Node 20.9+.

```bash
npm install
cp .env.example .env.local   # fill in the values below
npm run dev                  # http://localhost:3000
```

Try it with synthetic data and no sign-in:

```bash
NEXT_PUBLIC_DEMO_MODE=1 npm run dev
```

Checks:

```bash
npm run lint && npm run typecheck && npm test && npm run build
# Offline smoke test (needs Chrome): run a demo build on port 3100, then
NEXT_PUBLIC_DEMO_MODE=1 npm run build && NEXT_PUBLIC_DEMO_MODE=1 npx next start -p 3100 &
BASE_URL=http://localhost:3100 npm run test:smoke
```

`npm test` includes unit tests for progression, schedule, Health parsing, and the offline outbox. It also runs the real migrations in an embedded Postgres (PGlite) to check row-level security, the signup lock, deduplication and Health ingestion.

## Environment variables

| Name | Where | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | browser + server | Publishable key. `NEXT_PUBLIC_SUPABASE_ANON_KEY` also works (the Vercel integration sets it). |
| `SUPABASE_SECRET_KEY` | **server only** | Secret key (`SUPABASE_SERVICE_ROLE_KEY` also works). Used only by `/api/health/ingest`. Never prefix it with `NEXT_PUBLIC_`. |
| `NEXT_PUBLIC_DEMO_MODE` | optional | `1` = synthetic local data, no sign-in. Never set it in production. |

`.env.local` and `data/private/` are git-ignored. This repository is public, so never commit real health data, keys or tokens.

## Supabase setup

1. Create a project (or use the one the Vercel integration created) and install the [Supabase CLI](https://supabase.com/docs/guides/cli).
2. Link and apply migrations:
   ```bash
   supabase login
   supabase link --project-ref <ref>
   supabase db push
   ```
   This creates every table with row-level security (`user_id = auth.uid()`). A trigger rejects any new account once one exists, so sign-ups close after you sign in the first time.
3. **Auth → URL configuration:** set *Site URL* to `https://fitness.<your-domain>`. Add `https://fitness.<your-domain>/auth/confirm` and `http://localhost:3000/auth/confirm` to *Redirect URLs*.
4. **Auth → Email templates → Magic link:** include the one-time code so you can sign in inside the Home Screen app (iOS gives it separate storage from Safari):
   ```html
   <h2>Sign in to Form</h2>
   <p>Your code: <strong>{{ .Token }}</strong></p>
   <p>Or <a href="{{ .ConfirmationURL }}">open this link</a> on the same device.</p>
   ```
5. Supabase's built-in email sender is heavily rate-limited. If codes do not arrive, add custom SMTP (for example Resend) under *Auth → SMTP*.
6. Optionally pin the owner email so no one else can ever claim the account (SQL editor):
   ```sql
   update private.config set owner_email = 'you@example.com';
   ```
7. Sign in once at `/login`. The program and starting weights are seeded automatically on first sign-in.
8. Seed your InBody scans from the git-ignored file `data/private/inbody.json`:
   ```bash
   npm run seed:private
   ```
9. Scale readings arrive through Apple Health: turn on Apple Health in the VeSync app so it writes weight and body fat there, then set up the Apple Shortcut (below).

## Vercel deployment and custom domain

1. Import the GitHub repository in Vercel (framework: Next.js). Production deploys from `main`.
2. **Settings → Environment Variables** (Production and Preview): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or the integration's `NEXT_PUBLIC_SUPABASE_ANON_KEY`), and `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`). Redeploy after changing them.
3. **Settings → Domains:** add `fitness.<your-domain>`. At your DNS host add a `CNAME` for `fitness` with the target Vercel shows. Vercel issues the HTTPS certificate automatically. New DNS records can take up to an hour to reach every resolver.
4. Update the Supabase Site URL and redirect URLs (step 3 above) to match the domain.

## Install on iPhone

Open `https://fitness.<your-domain>` in Safari, sign in with the emailed code, then **Share → Add to Home Screen**. Open the Home Screen app and sign in there once more; it keeps its own storage.

## Apple Health sync (Apple Shortcuts)

A web app cannot read HealthKit directly, so a personal Shortcut on your iPhone reads Health and posts to this app. It is free and built into iOS; your data goes straight from the phone to your site.

Data path: VeSync scale → VeSync app → Apple Health → Shortcut → `POST /api/health/ingest`.

1. In the VeSync app, turn on Apple Health sharing.
2. In this app: **Settings → Apple Health → Connect.** Copy the URL and the Authorization value; the token is shown once and only its SHA-256 hash is stored.
3. In **Shortcuts**, create a shortcut named "Send to Form":
   1. **Find Health Samples** where Type is *Weight*, sort by *Start Date*, *Latest First*, limit 1.
   2. **Format Date**: the sample's *Start Date*, format *ISO 8601*, include time.
   3. **Find Health Samples** where Type is *Body Fat Percentage*, latest first, limit 1.
   4. **Find Health Samples** where Type is *Steps*, Start Date *is today*, **Group By Day**, limit 1.
   5. **Get Contents of URL**: the URL from step 2, Method **POST**, Header `Authorization` = the Authorization value, Request Body **JSON**:
      - `weight` (Number) = Weight sample → *Value*
      - `weight_date` (Text) = Formatted Date
      - `body_fat` (Number) = Body Fat sample → *Value*
      - `steps` (Number) = Steps sample → *Value*
   6. Run it once and allow Health access. Settings shows the last sync time.
4. **Automation → New → Time of Day**, for example 9:00 PM daily, **Run Immediately**, run "Send to Form".

Health data is locked while the phone is locked, so a run with the phone locked may send nothing; tap the shortcut any time to sync by hand. Every field is optional and sending twice is harmless. Weight and body fat arrive as the **scale** series, steps go to daily activity, and InBody scans are entered by hand. To revoke access, tap **New token** in Settings.

The endpoint also still accepts Health Auto Export's REST API JSON (export version 2).

## Data model

`settings`, `exercises`, `program_days`, `program_exercises`, `sessions`, `set_logs`, `body_measurements` (`source` = `scale` | `inbody` | `manual`, unique on source + time), `activity_daily`, `health_tokens`. See `supabase/migrations/`.
