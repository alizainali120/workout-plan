/**
 * Prints a one-time sign-in link and code for the owner without sending email
 * (works around Supabase's built-in email rate limit). Server key required.
 *   npm run login-link -- [https://fitness.example.com]
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local');
const site = process.argv[2] ?? 'http://localhost:3000';

const sb = createClient(url, key, { auth: { persistSession: false } });
const { data: list, error: listError } = await sb.auth.admin.listUsers();
if (listError) throw listError;
const owner = list.users[0];
if (!owner?.email) throw new Error('No account yet. Sign in once from /login first.');

const { data, error } = await sb.auth.admin.generateLink({ type: 'magiclink', email: owner.email });
if (error) throw error;
const { hashed_token, email_otp } = data.properties;
console.log(`Account: ${owner.email}`);
console.log(`Code (type it on /login after "Email me a code" fails, or use the link): ${email_otp}`);
console.log(`Link (single use, about 1 hour): ${site}/auth/confirm?token_hash=${hashed_token}&type=magiclink`);
