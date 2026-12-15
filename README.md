# Form fitness tracker — unfinished local preview

This repository currently contains a local-only workout logger. It is **not ready to deploy or use for private health data**. Production builds intentionally show a setup-incomplete screen: owner authentication, server-side persistence and access control have not been implemented. Local data is stored in browser localStorage and is not synced or backed up.

## Run locally

Use Node 20.9 or newer. Run `npm install`, then `npm run dev` and open http://localhost:3000. Use synthetic data only. Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` for checks.

The four lifting templates and recovery guidance are included. Session data snapshots the exercise prescription, and the rest timer uses an absolute end time. A session can be resumed on this browser. The previous-load placeholder is only a suggestion and is not saved until entered.

## Remaining before deployment

Implement and test invited-owner Supabase Auth, RLS and cloud persistence; per-account IndexedDB offline queue and conflict handling; measurement entry, imports, exports and progress; Health Auto Export token and ingestion endpoint; installation icons for iOS and a public-assets-only service worker; and full browser, security and integration tests. Configure isolated Supabase projects for production and previews, Vercel environment variables, auth redirects, and the custom domain only after these are complete. No live iPhone delivery has been tested.

The intended phone data path is compatible scale → VeSync → Apple Health → Health Auto Export → the application's HTTPS endpoint. The PWA cannot access HealthKit directly. The [Health Auto Export documentation](https://help.healthyapps.dev/en/health-auto-export/getting-started/supported-data/) lists supported metrics; no integration is implemented here.
