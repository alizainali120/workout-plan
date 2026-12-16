'use client';
import { useRef, useState } from 'react';
import { Copy, FileUp, HeartPulse, LogOut, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useData, useStore } from '@/lib/data/store';
import { formatShortDate, todayIn } from '@/lib/dates';
import { parseScaleCsv, type ParseResult } from '@/lib/import/scale-csv';
import { SCHEDULED_CHANGES } from '@/lib/program/data';
import { programWeek } from '@/lib/program/schedule';
import { browserClient } from '@/lib/supabase/browser';
import { DEMO_MODE } from '@/lib/supabase/env';

export function SettingsScreen() {
  const data = useData();
  const store = useStore();
  const { settings } = data;
  const week = programWeek(todayIn(settings.timezone), settings.program_start_date);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const toggleDelay = (key: string, delayed: boolean) => {
    const next = delayed ? [...new Set([...settings.delayed_swaps, key])] : settings.delayed_swaps.filter((k) => k !== key);
    store.updateSettings({ delayed_swaps: next });
  };

  return (
    <div className="space-y-4">
      <h1 className="pt-1 text-[28px] font-bold tracking-tight">Settings</h1>

      <Section title="Training">
        <Row label="Low-recovery or travel mode" hint="Mon, Tue and Thu only · 2 sets each · no HIIT · incline walk 4–8%. Progression is kept.">
          <Switch checked={settings.low_recovery_mode} onCheckedChange={(v) => store.updateSettings({ low_recovery_mode: v })} aria-label="Low-recovery mode" />
        </Row>
        <div className="space-y-2 pt-1">
          <p className="text-sm font-medium">Scheduled changes</p>
          {SCHEDULED_CHANGES.map((c) => {
            const delayed = settings.delayed_swaps.includes(c.key);
            return (
              <Row key={c.key} label={`Week ${c.week}: ${c.title}`} hint={delayed ? 'Delayed: keeping the current exercise.' : week >= c.week ? 'Active now.' : `Starts in week ${c.week}.`}>
                <Switch checked={delayed} onCheckedChange={(v) => toggleDelay(c.key, v)} aria-label={`Delay ${c.title}`} />
              </Row>
            );
          })}
          <p className="text-xs text-muted-foreground">Switch on to delay a change.</p>
        </div>
      </Section>

      <Section title="Dates">
        <div className="grid grid-cols-1 gap-3">
          <DateField label="Program start (week 1)" value={settings.program_start_date} onChange={(v) => store.updateSettings({ program_start_date: v })} />
          <div className="grid grid-cols-2 gap-3">
            <DateField label="Trip starts" value={settings.trip_start} onChange={(v) => store.updateSettings({ trip_start: v })} />
            <DateField label="Trip ends" value={settings.trip_end} onChange={(v) => store.updateSettings({ trip_end: v })} />
          </div>
          <DateField label="First InBody re-scan (then every 4 weeks)" value={settings.inbody_first_due} onChange={(v) => store.updateSettings({ inbody_first_due: v })} />
        </div>
      </Section>

      <ImportSection />
      <HealthSection />

      <Section title="Sync">
        <Row label={store.pending ? `${store.pending} change${store.pending === 1 ? '' : 's'} waiting` : 'Everything is synced'} hint={store.online ? 'Online' : 'Offline: changes are saved on this device and sync when you reconnect.'}>
          <button type="button" onClick={() => void store.syncNow()} className="grid size-11 place-items-center rounded-xl bg-secondary" aria-label="Sync now">
            <RefreshCw className={store.syncing ? 'size-5 animate-spin' : 'size-5'} />
          </button>
        </Row>
        {store.syncError ? (
          <div className="space-y-2 rounded-2xl bg-destructive/15 p-3 text-sm text-destructive">
            <p>The server rejected a change: {store.syncError}</p>
            <button type="button" onClick={store.discardFailed} className="h-10 rounded-xl bg-destructive/20 px-3 font-medium">Discard that change</button>
          </div>
        ) : null}
      </Section>

      <Section title="Account">
        <p className="text-sm text-muted-foreground">{store.email}</p>
        {!DEMO_MODE ? <PasswordForm /> : null}
        {confirmSignOut && store.pending > 0 ? (
          <p className="text-sm text-destructive">{store.pending} unsynced change(s) on this device will be lost. Tap again to sign out anyway.</p>
        ) : null}
        <button
          type="button"
          onClick={() => (store.pending > 0 && !confirmSignOut ? setConfirmSignOut(true) : void store.signOut())}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-border font-medium"
        >
          <LogOut className="size-4" /> {DEMO_MODE ? 'Reset demo data' : 'Sign out'}
        </button>
        <p className="text-xs text-muted-foreground">Signing out removes your data from this device. It stays in your account.</p>
      </Section>
    </div>
  );
}

function PasswordForm() {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 10) return void toast.error('Use at least 10 characters.');
    setBusy(true);
    const { error } = await browserClient().auth.updateUser({ password });
    setBusy(false);
    if (error) toast.error(error.message);
    else {
      setPassword('');
      toast.success('Password saved. You can now sign in without email.');
    }
  };
  return (
    <form onSubmit={save} className="space-y-2">
      <Label htmlFor="new-password">Password (sign in without email)</Label>
      <div className="flex gap-2">
        <Input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 10 characters" className="h-12 rounded-xl text-base" />
        <button disabled={busy || !password} className="h-12 shrink-0 rounded-xl bg-secondary px-4 font-medium disabled:opacity-50">{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-3xl border border-border bg-card p-4">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[15px] font-medium leading-snug">{label}</p>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function DateField({ label, value, onChange }: { label: string; value: string; onChange(v: string): void }) {
  const id = label.replace(/\W+/g, '-').toLowerCase();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="date" defaultValue={value} onBlur={(e) => e.target.value && e.target.value !== value && onChange(e.target.value)} className="h-12 rounded-xl" />
    </div>
  );
}

function ImportSection() {
  const data = useData();
  const store = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<(ParseResult & { name: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);

  const pick = async (file: File) => {
    setSummary(null);
    try {
      const result = parseScaleCsv(await file.text(), data.settings.timezone);
      setParsed({ ...result, name: file.name });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not read that file');
    }
  };

  const run = async () => {
    if (!parsed) return;
    setBusy(true);
    try {
      const { inserted } = await store.importScale(parsed.rows);
      const dup = parsed.rows.length - inserted + parsed.duplicatesInFile;
      setSummary(`${parsed.rows.length + parsed.duplicatesInFile + parsed.invalid.length} rows: ${inserted} imported, ${dup} already there, ${parsed.invalid.length} skipped as invalid.`);
      setParsed(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Import failed. Are you online?');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Import">
      <p className="text-sm text-muted-foreground">Home scale history (VeSync <code>scale-history.csv</code>). Readings are stored as the scale series and never mixed with InBody scans. Importing twice skips duplicates.</p>
      <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && void pick(e.target.files[0])} />
      {!parsed ? (
        <button type="button" onClick={() => input.current?.click()} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-secondary font-medium">
          <FileUp className="size-4" /> Choose CSV
        </button>
      ) : (
        <div className="space-y-2 rounded-2xl bg-secondary/50 p-3 text-sm">
          <p className="font-medium">{parsed.name}</p>
          <p className="text-muted-foreground">
            {parsed.rows.length} readings
            {parsed.rows.length ? `, ${formatShortDate(parsed.rows[0].measured_at.slice(0, 10))} to ${formatShortDate(parsed.rows.at(-1)!.measured_at.slice(0, 10))}` : ''}
            {parsed.invalid.length ? ` · ${parsed.invalid.length} invalid` : ''}
            {parsed.duplicatesInFile ? ` · ${parsed.duplicatesInFile} repeated in file` : ''}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setParsed(null)} className="h-11 rounded-xl border border-border">Cancel</button>
            <button type="button" disabled={busy || !parsed.rows.length} onClick={() => void run()} className="h-11 rounded-xl bg-primary font-semibold text-primary-foreground disabled:opacity-50">
              {busy ? 'Importing…' : 'Import'}
            </button>
          </div>
        </div>
      )}
      {summary ? <p className="rounded-2xl bg-primary/10 p-3 text-sm text-primary">{summary}</p> : null}
    </Section>
  );
}

function HealthSection() {
  const data = useData();
  const store = useStore();
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const endpoint = typeof window === 'undefined' ? '' : `${window.location.origin}/api/health/ingest`;

  const create = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/health/token', { method: 'POST' });
      const body = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !body.token) throw new Error(body.error ?? 'Could not create a token');
      setToken(body.token);
      void store.syncNow();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not create a token');
    } finally {
      setBusy(false);
    }
  };

  const copy = (text: string) => void navigator.clipboard.writeText(text).then(() => toast.success('Copied'));

  return (
    <Section title="Apple Health">
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <HeartPulse className="mt-0.5 size-4 shrink-0 text-primary" />
        Uses the Health Auto Export iPhone app (premium) to send weight, body fat, steps and sleep here. iOS may not run it exactly on schedule.
      </p>
      {data.healthToken ? (
        <p className="text-sm">Token created {formatShortDate(data.healthToken.created_at.slice(0, 10))}{data.healthToken.last_used_at ? ` · last sync ${new Date(data.healthToken.last_used_at).toLocaleString()}` : ' · not used yet'}</p>
      ) : null}
      {token ? (
        <div className="space-y-2 rounded-2xl bg-secondary/60 p-3 text-sm">
          <p className="font-medium">Copy this now. It will not be shown again.</p>
          <CopyField label="URL" value={endpoint} onCopy={copy} />
          <CopyField label="Header: Authorization" value={`Bearer ${token}`} onCopy={copy} />
        </div>
      ) : null}
      <button type="button" disabled={busy || DEMO_MODE} onClick={() => void create()} className="h-12 w-full rounded-2xl bg-secondary font-medium disabled:opacity-50">
        {busy ? 'Creating…' : data.healthToken ? 'Replace token' : 'Create sync token'}
      </button>
      <p className="text-xs text-muted-foreground">Replacing the token stops the old one immediately. Setup steps are in the README.</p>
    </Section>
  );
}

function CopyField({ label, value, onCopy }: { label: string; value: string; onCopy(v: string): void }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded-lg bg-background p-2 text-xs">{value}</code>
        <button type="button" onClick={() => onCopy(value)} aria-label={`Copy ${label}`} className="grid size-10 shrink-0 place-items-center rounded-xl bg-background"><Copy className="size-4" /></button>
      </div>
    </div>
  );
}
