# Form: private fitness tracker

A single-user, mobile-first workout tracker (installable PWA) for a lean-and-cut program. It opens to the next workout in a rotation, logs a whole session offline in about 10 taps, adapts to how you actually train (skips, swaps, travel, tired days), and charts body weight, waist, main lifts, steps and calories.

The full training plan and every rule the app uses to change it are written up for a coach in [`docs/TRAINING-PLAN.md`](docs/TRAINING-PLAN.md).

Stack: Next.js 16 (App Router), TypeScript, Tailwind CSS 4, shadcn/ui, Recharts, Supabase (Postgres + Auth), Vercel.

## What it does

**Workout screen**
- **What to do today:** the next workout in a rotation (Upper A → Lower A → Upper B → Lower B → Shoulders/arms), not tied to the weekday. Rest is suggested after three training days in a row, and never more than 5 training days in any 7. "Then …" shows the next three.
- **Change:** pick any workout instead: the five gym ones, **Power and core** (med ball, push press, pull-ups, woodchop, back extension), **Home bodyweight** (pull-ups, push-ups, squats, lunges, knee raises, then Cindy), **Core at home**, **Run or cardio**, or **Rest**. The rotation continues from what you did. Workouts can be renamed, and you can do more than one a day ("Also today").
- **Switches** in Change:
  - **Hotel gym:** dumbbell or bodyweight versions of every exercise, equipment-free abs and HIIT.
  - **Easy day:** one set fewer, no weight increases, no HIIT.
- **Log something else:** a run, bike, swim, outdoor walk, rower or stairs on the side (minutes, plus incline and speed), without replacing the day's workout.
- **Reminder cards** that stay until done or snoozed:
  - waist check every week;
  - progress photos every 4 weeks.

**Logging**
- Sets × rep range with last time's numbers and a suggested weight. Tick sets, or tap **Same as last time** / **Log all sets**. A rest timer survives a locked phone.
- **Skip** or **Swap** any exercise: listed alternates, or search every exercise.
- **Add exercise** (gym days) or **Log an exercise** (rest, run and core days): what you add most, then suggestions, search, or a new exercise of your own.
- **Cardio items** log minutes, incline and speed (rounds for HIIT and Cindy).
  - Walk advice comes from your walks: after two at the same setting that did not feel hard, +1% incline up to 12%, then +0.1 mph up to 3.5. Walks and runs can be marked Easy, About right or Hard.
  - Off-plan sessions (a very steep walk, long HIIT, a very long run) get a reminder then and next time.
- **Calories:** a finished workout shows an estimated calorie burn, and after lifting the app suggests protein.

**Progression and coaching**
- **Double progression:**
  - every set at the top of the range with good form → +5 lb (+2.5 lb for raises, reverse fly, curls and dumbbells);
  - two sessions in a row of falling reps → a 5–10% drop;
  - otherwise hold;
  - bodyweight moves add reps;
  - assisted machines progress by taking assistance off;
  - a finished exercise can be marked Easy, About right or Hard, and "Hard" holds the weight once more.
- **Coaching rules:**
  - an alternate picked 3 times running is offered as the new default;
  - an accessory skipped 3 times asks Hide it or Keep; hidden ones come back every fourth skip;
  - key lifts are only nudged, never hidden;
  - the 3-week weight trend (target 0.25–0.75 lb a week, read with the waist and logged food) and weekly steps (target 8,000) produce one line of advice each. Food comes before more walking.
- **Planned swaps by week**, counting from your first logged workout: Romanian deadlift (week 3) and hip thrust (week 7). Each asks Switch or Not yet first.
- **A daily tip:** protein, sleep, water, walking after meals and so on.

**Food screen**
- Daily totals against 2,400 kcal, 160 g protein, 280 g carbs and 70 g fat.
- Your own food list: add a food once (or **fill it from a label** by pasting text copied from a photo with Live Text), mark guesses such as restaurant wings as estimates, and edit later without changing past days.
- **Your usual:** most-logged foods, weighted to the time of day, log in one tap with Undo. Half servings, earlier days, and a 7-day average.

**Progress screen**
- Scale weight (90 days) with a 7-day average.
- Waist.
- Main lifts (heaviest set each session).
- **Activity rings** (top of Progress): three rings a day, like Apple Health — a workout logged, 8,000 steps, 160 g protein — for the week or month, with days worked out, days each goal was hit and days all three were hit. Tap a day for its numbers.
- Steps (14 days).
- Calories burned: Apple Health active energy, plus estimates for logged workouts.

**Reminders on your phone**
- The Apple Health Shortcut (below) shows one notification at 5 PM when needed: no workout in 3+ days, waist check due, or a low step count.

**Offline**
- The app shell is cached by a service worker.
- Data and pending writes live in IndexedDB per account.
- Writes are idempotent (client-generated ids), so reconnecting never duplicates a set.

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

`npm test` includes unit tests for progression, schedule, the workout rotation, coaching rules, cardio advice, calorie estimates, reminders, Health parsing, and the offline outbox. It also runs the real migrations in an embedded Postgres (PGlite) to check row-level security, the signup lock, deduplication and Health ingestion.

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
   This creates every table with row-level security (`user_id = auth.uid()`). Run it again after pulling new migrations (for example the active-energy and plan-review/food ones). A trigger rejects any new account once one exists, so sign-ups close after you sign in the first time.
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
7. Sign in once at `/login` and set a password (Settings → Account) so later sign-ins do not depend on email. The program and starting weights are seeded automatically, and new workouts and exercises are added on later loads without touching your changes.
   - Locked out? `npm run login-link -- https://fitness.<your-domain>` prints a one-time sign-in code.
8. Scale readings arrive through Apple Health: turn on Apple Health in the VeSync app so it writes weight and body fat there, then set up the Apple Shortcut (below).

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
3. In **Shortcuts**, create a shortcut (for example "Fitness data Transfer"):
   1. **Find Health Samples** where Type is *Weight*, sort by *Start Date*, *Latest First*, limit 1.
   2. **Format Date**: the sample's *Start Date*, format *ISO 8601*, include time.
   3. **Find Health Samples** where Type is *Body Fat Percentage*, latest first, limit 1.
   4. **Find Health Samples** where Type is *Steps*, Start Date *is in the last 7 days*, **Group By Day**, sort by *Start Date*, no limit. Check that **Group By** says *Day*: without it the shortcut sends one few-minute sample (for example 45 steps) instead of the day's total.
   5. **Find Health Samples** where Type is *Active Energy*, the same options as steps.
   6. **Get Contents of URL**: the URL from step 2, Method **POST**, Header `Authorization` = the Authorization value, Request Body **JSON**:
      - `weight` (Number) = Weight sample → *Value*
      - `weight_date` (Text) = Formatted Date
      - `body_fat` (Number) = Body Fat sample → *Value*
      - `steps` (Text) = Steps samples → *Value*
      - `steps_dates` (Text) = Steps samples → *Start Date*
      - `active_kcal` (Text) = Active Energy samples → *Value*
      - `active_dates` (Text) = Active Energy samples → *Start Date*

      The step and energy fields are **Text** because each holds a list, one day per line; the app pairs each value with its date. Sending the whole week means a day missed by a locked-phone run is filled in by the next run. Totals are never lowered.
   7. **Get Dictionary Value** for key `message` in *Contents of URL*; **If** *Dictionary Value* *has any value* → **Show Notification** with *Dictionary Value*. This is the daily reminder (no workout in 3+ days, waist check due, or a low step count). It is only sent between noon and 8 PM, and is empty on most days.
   8. Run it once and allow Health access. Settings shows the last sync time.
4. **Automation → New → Time of Day**: 5:00 PM daily (reminders) and 9:00 PM daily (the day's full totals, no reminder), both **Run Immediately**, running the same shortcut.

Health data is locked while the phone is locked, so a run with the phone locked may send nothing; tap the shortcut any time to sync by hand. Every field is optional and sending twice is harmless. Weight and body fat arrive as the **scale** series; steps and active calories go to daily activity. To revoke access, tap **New token** in Settings.

The endpoint also still accepts Health Auto Export's REST API JSON (export version 2).

## Food from Siri, and meal-time reminders (Apple Shortcuts)

Both use the same token as the Health sync (Settings → Apple Health). Neither needs a server schedule: the phone runs them.

**"Hey Siri, log food"** — logs from your own food list, no app opening:
1. New shortcut named **Log food**.
2. **Dictate Text** (or **Ask for Input** → Text, to type).
3. **Get Contents of URL**: `https://<your-domain>/api/food/quick`, Method **POST**, Header `Authorization` = the Authorization value, Request Body **JSON**: `text` (Text) = Dictated Text.
4. **Get Dictionary Value** `message` from *Contents of URL* → **Show Notification** (or **Speak Text**) with it.

Say it like "two eggs and a greek yogurt" or "half a protein bar". Amounts can be words or numbers. Each item is matched to a food you have saved; anything it cannot match confidently is read back to you ("Not in your foods: chipotle bowl") so you can add it once in the app. Put the shortcut on the Action button, Back Tap or a home-screen widget for one-press logging.

**Barcode from the Shortcut** (optional): a second shortcut with **Scan QR or Barcode**, then the same **Get Contents of URL** with `barcode` (Text) = the scanned code. It finds the product in your foods or in Open Food Facts and logs one serving.

**Meal-time reminders:** a shortcut **Food check** with **Get Contents of URL** `https://<your-domain>/api/food/nudge` (Method GET, the same `Authorization` header) → **Get Dictionary Value** `message` → **If** it *has any value* → **Show Notification**. Then **Automation → Time of Day** at **1:30 PM**, **7:30 PM** and **9:30 PM**, **Run Immediately**, running Food check. It stays silent when you have already logged:
- 1:30 PM: only if nothing was logged since 10:30 AM;
- 7:30 PM: only if nothing was logged since 4 PM (it says what you have so far);
- 9:30 PM: only if the day looks thin (under 3 entries or 1,200 kcal), as a nudge to open Food, where a **Missed anything today?** card lists each meal with your usual foods.

It reads no Health data, so it works with the phone locked.

**Barcodes in the app:** the barcode button next to New on the Food tab opens the camera. A product you have scanned before is found in your own list; a new one is looked up in [Open Food Facts](https://world.openfoodfacts.org) (free, open data) and opens prefilled for you to check and save. Run `supabase db push` once for the `foods.barcode` column.

## Data model

- `settings`: time zone; `low_recovery_mode` is the Hotel gym switch.
- `exercises`, plus any you create (`custom-…` ids).
- `program_days`: workouts 1–9.
  - 1, 2, 4, 5 and 6 are the gym rotation;
  - 3 is Run or cardio, 7 Rest, 8 Home bodyweight, 9 Core at home.
- `program_exercises`.
- `sessions`: `checklist` holds ticked items plus:
  - `extra:<exercise>` for added exercises;
  - `skip:<slot>` for skips;
  - `log:<item>` for cardio minutes, incline, speed and rounds;
  - `mode:easy` for Easy day;
  - `effort:<exercise>` for Easy, About right or Hard.
- `set_logs`: added exercises use `extra-<exercise>` as the slot id.
- `body_measurements` (`source` = `scale` | `inbody` | `manual`, unique on source + time).
- `activity_daily`: steps, sleep, `active_kcal`.
- `health_tokens`.
- `foods`: your food list, macros per serving, `estimate` for guesses.
- `food_logs`: what was eaten each day, with totals copied in so later edits to a food never change past days.

See `supabase/migrations/`.
