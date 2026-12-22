'use client';
import { useEffect, useState } from 'react';
import { CloudOff, Dumbbell, LineChart, Utensils, Loader2, RefreshCw, Settings2 } from 'lucide-react';
import { StoreProvider, useStore } from '@/lib/data/store';
import { cn } from '@/lib/utils';
import { FoodScreen } from './food';
import { Progress } from './progress';
import { RestTimerProvider } from './rest-timer';
import { SettingsScreen } from './settings';
import { Today } from './today';

type Tab = 'today' | 'food' | 'progress' | 'settings';
const TABS: { id: Tab; label: string; icon: typeof Dumbbell }[] = [
  { id: 'today', label: 'Workout', icon: Dumbbell },
  { id: 'food', label: 'Food', icon: Utensils },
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
  const [tab, setTab] = useState<Tab>('today');

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the hash is only readable after hydration
    setTab(readTab() ?? 'today');
    const onHash = () => setTab(readTab() ?? 'today');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      void navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  // iOS home-screen apps sometimes start with the page measured shorter than
  // the screen (by about the status bar's height) until the page scrolls, so a
  // bar pinned to the bottom floats ~60 pt up. A short page cannot scroll, so it
  // can stay that way. Measure the gap and move the tab bar down by it.
  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
    if (!standalone) return;
    // The screen size is not a reliable reference (iOS can report a normal
    // viewport shorter than the screen), so compare with the tallest viewport
    // this device has reported in this orientation, remembered across launches.
    const measure = () => {
      const landscape = window.matchMedia('(orientation: landscape)').matches;
      const key = `viewport-max:${screen.width}x${screen.height}:${landscape ? 'l' : 'p'}`;
      const h = window.innerHeight;
      let tallest = Number(localStorage.getItem(key)) || 0;
      if (h > tallest) {
        tallest = h;
        localStorage.setItem(key, String(h));
      }
      const gap = tallest - h;
      // Only a status-bar-sized gap is this bug; a keyboard or anything else is left alone.
      document.documentElement.style.setProperty('--tabbar-drop', gap > 0 && gap <= 80 ? `${gap}px` : '0px');
    };
    const soon = () => { measure(); requestAnimationFrame(measure); };
    const onVisible = () => { if (document.visibilityState === 'visible') soon(); };
    soon();
    const timers = [100, 500, 1500].map((ms) => setTimeout(measure, ms));
    window.addEventListener('resize', measure);
    window.addEventListener('pageshow', soon);
    window.addEventListener('orientationchange', soon);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener('resize', measure);
      window.removeEventListener('pageshow', soon);
      window.removeEventListener('orientationchange', soon);
      document.removeEventListener('visibilitychange', onVisible);
    };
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
      {/* Solid strip behind the status bar so scrolled content never blurs under it. */}
      <div aria-hidden className="fixed inset-x-0 top-0 z-30 h-[env(safe-area-inset-top)] bg-background" />
      <main className="px-4 pt-[calc(env(safe-area-inset-top)+1.25rem)]">
        <SyncNotice onOpen={() => go('settings')} hideOnSettings={tab === 'settings'} />
        {tab === 'today' && <Today />}
        {tab === 'food' && <FoodScreen />}
        {tab === 'progress' && <Progress />}
        {tab === 'settings' && <SettingsScreen />}
      </main>
      <nav aria-label="Main" className="pb-safe fixed inset-x-0 bottom-[calc(-1*var(--tabbar-drop,0px))] z-40 border-t border-border bg-background/90 backdrop-blur-xl">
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

/**
 * Sync status as a solid banner at the top of the page (not a floating,
 * see-through pill, which iOS drew blurred and over the heading).
 */
function SyncNotice({ onOpen, hideOnSettings }: { onOpen(): void; hideOnSettings: boolean }) {
  const { pending, online, syncing, syncError } = useStore();
  if (online && pending === 0 && !syncError) return null;
  if (syncError) {
    // Settings shows the full error with its own actions.
    if (hideOnSettings) return null;
    return (
      <button type="button" onClick={onOpen} className="mb-3 flex w-full items-center gap-2 rounded-2xl bg-red-950 px-3 py-2.5 text-left text-sm font-medium text-red-100 active:bg-red-900">
        <RefreshCw className="size-4 shrink-0" />
        <span className="flex-1">A change did not sync. It will keep retrying.</span>
        <span className="shrink-0 text-red-300">Details</span>
      </button>
    );
  }
  return (
    <p className="mb-3 flex items-center gap-2 rounded-2xl bg-secondary px-3 py-2 text-sm text-muted-foreground">
      {!online ? <CloudOff className="size-4 shrink-0" /> : <RefreshCw className={cn('size-4 shrink-0', syncing && 'animate-spin')} />}
      {!online ? `Offline${pending ? ` · ${pending} to sync when you are back online` : ''}` : `Syncing ${pending}…`}
    </p>
  );
}
