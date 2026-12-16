'use client';
import { useEffect, useState } from 'react';
import { CloudOff, Dumbbell, House, LineChart, Loader2, RefreshCw, Settings2 } from 'lucide-react';
import { StoreProvider, useStore } from '@/lib/data/store';
import { todayIn } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { Home } from './home';
import { Progress } from './progress';
import { RestTimerProvider } from './rest-timer';
import { SettingsScreen } from './settings';
import { Today } from './today';

export type Tab = 'home' | 'today' | 'progress' | 'settings';
const TABS: { id: Tab; label: string; icon: typeof House }[] = [
  { id: 'home', label: 'Home', icon: House },
  { id: 'today', label: 'Today', icon: Dumbbell },
  { id: 'progress', label: 'Progress', icon: LineChart },
  { id: 'settings', label: 'Settings', icon: Settings2 },
];

function readTab(): Tab | null {
  const h = window.location.hash.slice(1);
  return TABS.some((t) => t.id === h) ? (h as Tab) : null;
}

export function AppShell() {
  return (
    <StoreProvider>
      <RestTimerProvider>
        <Shell />
      </RestTimerProvider>
    </StoreProvider>
  );
}

function Shell() {
  const store = useStore();
  const [tab, setTab] = useState<Tab>('home');

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the hash is only readable after hydration
    setTab(readTab() ?? 'home');
    const onHash = () => setTab(readTab() ?? 'home');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Open straight into an unfinished workout from today.
  const data = store.data;
  const hasOpenSession = !!data && data.sessions.some((s) => !s.finished_at && s.date === todayIn(data.settings.timezone));
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time redirect into an open workout
    if (hasOpenSession && !readTab()) setTab('today');
  }, [hasOpenSession]);

  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      void navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  const go = (t: Tab) => {
    history.replaceState(null, '', `#${t}`);
    setTab(t);
    window.scrollTo({ top: 0 });
  };

  if (store.status === 'loading' && !store.data) {
    return (
      <div className="grid min-h-dvh place-items-center text-muted-foreground">
        <Loader2 className="size-6 animate-spin" aria-label="Loading" />
      </div>
    );
  }
  if (!store.data) {
    return (
      <div className="mx-auto grid min-h-dvh max-w-sm place-items-center p-6 text-center">
        <div className="space-y-3">
          <p className="text-lg font-semibold">Could not load your data</p>
          <p className="text-sm text-muted-foreground">{store.error ?? 'Check your connection and try again.'}</p>
          <button className="rounded-xl bg-primary px-4 py-3 font-medium text-primary-foreground" onClick={() => location.reload()}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-dvh w-full max-w-lg pb-[calc(9rem+env(safe-area-inset-bottom))]">
      <SyncPill />
      <main className="px-4 pt-[max(env(safe-area-inset-top),1rem)]">
        {tab === 'home' && <Home go={go} />}
        {tab === 'today' && <Today />}
        {tab === 'progress' && <Progress />}
        {tab === 'settings' && <SettingsScreen />}
      </main>
      <nav aria-label="Main" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/90 backdrop-blur-xl">
        <div className="mx-auto grid max-w-lg grid-cols-4">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => go(id)}
              aria-current={tab === id ? 'page' : undefined}
              className={cn('flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium', tab === id ? 'text-primary' : 'text-muted-foreground')}
            >
              <Icon className="size-[22px]" strokeWidth={tab === id ? 2.4 : 1.8} />
              {label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

function SyncPill() {
  const { pending, online, syncing, syncError } = useStore();
  if (online && pending === 0 && !syncError) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[max(env(safe-area-inset-top),0.5rem)] z-50 flex justify-center">
      <div className={cn('flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium shadow-lg backdrop-blur', syncError ? 'border-destructive/50 bg-destructive/20 text-destructive' : 'border-border bg-card/90 text-muted-foreground')}>
        {!online ? <CloudOff className="size-3.5" /> : <RefreshCw className={cn('size-3.5', syncing && 'animate-spin')} />}
        {syncError ? 'Sync problem: see Settings' : !online ? `Offline${pending ? ` · ${pending} to sync` : ''}` : `Syncing ${pending}`}
      </div>
    </div>
  );
}
