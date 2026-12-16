'use client';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { browserClient } from '@/lib/supabase/browser';

/**
 * Email one-time code. The email also contains a link, but a code is what works
 * inside the Home Screen app, which does not share Safari's storage on iOS.
 */
export function LoginForm() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('error') ? 'That link expired or was already used. Request a new code.' : null,
  );

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await browserClient().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
    });
    setBusy(false);
    if (err) setError(/closed|not allowed|Database error/i.test(err.message) ? 'This app has an owner already. Sign-ups are closed.' : /rate limit/i.test(err.message) ? 'Too many emails sent recently. Wait a while, or use a code you already have.' : err.message);
    else setStep('code');
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await browserClient().auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (err) setError('That code did not work. Check it or request a new one.');
    else window.location.replace('/#today');
  };

  return step === 'email' ? (
    <form onSubmit={send} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-12 rounded-xl text-base" />
      </div>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      <button disabled={busy} className="h-12 w-full rounded-2xl bg-primary font-semibold text-primary-foreground disabled:opacity-60">
        {busy ? 'Sending…' : 'Email me a code'}
      </button>
      <button type="button" onClick={() => email.includes('@') ? (setError(null), setStep('code')) : setError('Enter your email first.')} className="h-11 w-full text-sm text-muted-foreground">
        I already have a code
      </button>
    </form>
  ) : (
    <form onSubmit={verify} className="space-y-4">
      <p className="text-sm text-muted-foreground">We sent a code to <span className="text-foreground">{email}</span>. Enter it here, or open the link on this device.</p>
      <div className="space-y-2">
        <Label htmlFor="code">Code</Label>
        <Input id="code" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} maxLength={10} className="tabular h-14 rounded-xl text-center text-2xl tracking-[0.4em]" />
      </div>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      <button disabled={busy || code.length < 6} className="h-12 w-full rounded-2xl bg-primary font-semibold text-primary-foreground disabled:opacity-60">
        {busy ? 'Checking…' : 'Sign in'}
      </button>
      <button type="button" onClick={() => { setStep('email'); setCode(''); }} className="h-11 w-full text-sm text-muted-foreground">Use a different email</button>
    </form>
  );
}
