'use client';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { browserClient } from '@/lib/supabase/browser';
import { cn } from '@/lib/utils';

type Mode = 'password' | 'email' | 'code';

/**
 * Password sign-in (no email needed), with an emailed one-time code as backup.
 * A code is what works inside the Home Screen app, which does not share
 * Safari's storage on iOS.
 */
export function LoginForm() {
  const [mode, setMode] = useState<Mode>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('error') ? 'That link expired or was already used.' : null,
  );

  const done = () => window.location.replace('/#today');

  const signInWithPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await browserClient().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (err) setError('Wrong email or password. If you have not set a password yet, use an email code and set one in Settings.');
    else done();
  };

  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await browserClient().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
    });
    setBusy(false);
    if (!err) return setMode('code');
    if (/closed|not allowed|Database error/i.test(err.message)) setError('This app has an owner already. Sign-ups are closed.');
    else if (/rate limit/i.test(err.message)) setError('Too many emails sent recently. Wait a while, sign in with your password, or use a code you already have.');
    else setError(err.message);
  };

  const verifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await browserClient().auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (err) setError('That code did not work. Check it or request a new one.');
    else done();
  };

  const emailField = (
    <div className="space-y-2">
      <Label htmlFor="email">Email</Label>
      <Input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-12 rounded-xl text-base" />
    </div>
  );
  const errorText = error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null;
  const primary = 'h-12 w-full rounded-2xl bg-primary font-semibold text-primary-foreground disabled:opacity-60';
  const link = 'h-11 w-full text-sm text-muted-foreground';

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 rounded-xl bg-secondary p-1" role="tablist">
        {(['password', 'email'] as const).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m || (m === 'email' && mode === 'code')}
            onClick={() => { setMode(m); setError(null); }}
            className={cn('h-10 rounded-lg text-sm font-semibold', mode === m || (m === 'email' && mode === 'code') ? 'bg-background' : 'text-muted-foreground')}>
            {m === 'password' ? 'Password' : 'Email code'}
          </button>
        ))}
      </div>

      {mode === 'password' ? (
        <form onSubmit={signInWithPassword} className="space-y-4">
          {emailField}
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 rounded-xl text-base" />
          </div>
          {errorText}
          <button disabled={busy} className={primary}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      ) : mode === 'email' ? (
        <form onSubmit={sendCode} className="space-y-4">
          {emailField}
          {errorText}
          <button disabled={busy} className={primary}>{busy ? 'Sending…' : 'Email me a code'}</button>
          <button type="button" onClick={() => (email.includes('@') ? (setError(null), setMode('code')) : setError('Enter your email first.'))} className={link}>
            I already have a code
          </button>
        </form>
      ) : (
        <form onSubmit={verifyCode} className="space-y-4">
          <p className="text-sm text-muted-foreground">Enter the code for <span className="text-foreground">{email}</span>, or open the emailed link on this device.</p>
          <div className="space-y-2">
            <Label htmlFor="code">Code</Label>
            <Input id="code" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} maxLength={10} className="tabular h-14 rounded-xl text-center text-2xl tracking-[0.4em]" />
          </div>
          {errorText}
          <button disabled={busy || code.length < 6} className={primary}>{busy ? 'Checking…' : 'Sign in'}</button>
          <button type="button" onClick={() => { setMode('email'); setCode(''); }} className={link}>Back</button>
        </form>
      )}
    </div>
  );
}
