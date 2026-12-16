/**
 * Public Supabase settings. Accepts both the Vercel–Supabase integration names
 * (ANON_KEY) and the newer publishable-key name. Referenced literally so Next.js
 * can inline them into the browser bundle.
 */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_PUBLIC_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

/** Demo mode runs entirely on synthetic local data with no sign-in (tests, screenshots). */
export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === '1';

export function supabaseConfigured(): boolean {
  return SUPABASE_URL !== '' && SUPABASE_PUBLIC_KEY !== '';
}
