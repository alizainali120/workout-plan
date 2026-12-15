# Form fitness tracker — unfinished local preview

This repository currently contains a local-only workout preview. It is **not ready for private health data**. Production is protected by HTTP Basic authentication, but server-side persistence and account-level access control have not been implemented. Data is stored in browser localStorage on each device and is not synced or backed up. Use synthetic data only.

## Run locally

Use Node 20.9 or newer. Run `npm install`, then `npm run dev` and open http://localhost:3000. Use synthetic data only. Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` for checks.

The four lifting templates and recovery guidance are included. Session data snapshots the exercise prescription, and the rest timer uses an absolute end time. A session can be resumed on this browser. Matching prior loads are suggested after equipment is selected. Progress offers device-only manual measurements, a seven-day average, CSV export, and a preview for a subset of VeSync CSV fields. Imports retain local wall times without offsets; unitless weights are interpreted as lb. CSV duplicates are detected by timestamp, metric and converted value, which cannot distinguish identical readings at the same timestamp. Use synthetic data only.

## Single-owner password gate

HTTP Basic authentication is available as an additional server-side gate. Set `BASIC_AUTH_USERNAME` (no colon) and a long, randomly generated `BASIC_AUTH_PASSWORD` in `.env.local` for a local test, or as server-only environment variables in Vercel for each intended environment. Do not use a `NEXT_PUBLIC_` prefix or commit credentials. The gate fails closed in production if either variable is missing. In development only, leaving both unset disables the gate. Use HTTPS outside localhost; HTTP Basic sends the credentials with each request and browsers may retain them. A successful password challenge also sets a secure, HttpOnly 30-day cookie; a Home Screen app may ask once separately from Safari and iOS may clear stored data. Changing either credential invalidates this cookie. There is no in-app sign-out, account recovery or built-in distributed rate limiting. This gate does not replace Supabase owner authorization, RLS, or the still-unimplemented private data store. The Health Auto Export route is independently protected by a device token when explicitly enabled; it remains disabled by default.

## Database work in progress

Local migrations define owner-only workout and measurement tables. `npm test` exercises its policies with embedded Postgres and synthetic accounts. It has not been tested or applied to a Supabase project, no owner is provisioned, and the app does not use these tables. Experimental cloud session sync, measurements, CSV reconciliation and Health Auto Export ingestion have synthetic local tests. Leave NEXT_PUBLIC_CLOUD_ENABLED and HEALTH_AUTO_EXPORT_ENABLED unset: owner setup, live Supabase integration and phone delivery are not yet verified. SUPABASE_SECRET_KEY is server-only and must never use a NEXT_PUBLIC_ prefix. Do not apply it to production yet. Docker was unavailable for local Supabase integration tests.

## Remaining before deployment

Implement and test invited-owner Supabase Auth, RLS and cloud persistence; per-account IndexedDB offline queue and conflict handling; private cloud measurement entry, reconciliation, imports, exports and complete progress views; live verification of Health Auto Export token and ingestion; a public-assets-only service worker; and full browser, security and integration tests. Configure isolated Supabase projects for production and previews, Vercel environment variables, auth redirects, and the custom domain only after these are complete. No live iPhone delivery has been tested.

The intended phone data path is compatible scale → VeSync → Apple Health → Health Auto Export → the application's HTTPS endpoint. The PWA cannot access HealthKit directly. The [Health Auto Export documentation](https://help.healthyapps.dev/en/health-auto-export/getting-started/supported-data/) lists supported metrics; the implemented endpoint is disabled until the remaining verification and setup are complete.
