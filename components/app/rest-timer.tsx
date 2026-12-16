'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { SkipForward, TimerReset } from 'lucide-react';

type Timer = { endsAt: number; total: number; label: string } | null;
type Ctx = { start(seconds: number, label: string): void; stop(): void; timer: Timer };

const TimerCtx = createContext<Ctx | null>(null);
const KEY = 'rest-timer';

export function useRestTimer() {
  const c = useContext(TimerCtx);
  if (!c) throw new Error('useRestTimer outside provider');
  return c;
}

let audio: AudioContext | null = null;

/** Must be called from a tap so iOS allows sound later. */
function primeAudio() {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
  } catch {
    audio = null;
  }
}

function chime() {
  try {
    navigator.vibrate?.([200, 100, 200]);
    if (!audio) return;
    for (const [i, f] of [880, 1320].entries()) {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, audio.currentTime + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + i * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + i * 0.18 + 0.3);
      o.connect(g).connect(audio.destination);
      o.start(audio.currentTime + i * 0.18);
      o.stop(audio.currentTime + i * 0.18 + 0.32);
    }
  } catch {
    // Sound is best effort.
  }
}

/** The timer stores an absolute end time, so it survives reloads and a locked phone. */
export function RestTimerProvider({ children }: { children: React.ReactNode }) {
  const [timer, setTimer] = useState<Timer>(null);
  const fired = useRef(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Timer;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore after hydration
      if (saved && saved.endsAt > Date.now()) setTimer(saved);
    } catch {
      // ignore
    }
  }, []);

  const start = useCallback((seconds: number, label: string) => {
    primeAudio();
    const t = { endsAt: Date.now() + seconds * 1000, total: seconds, label };
    fired.current = false;
    localStorage.setItem(KEY, JSON.stringify(t));
    setTimer(t);
  }, []);

  const stop = useCallback(() => {
    localStorage.removeItem(KEY);
    setTimer(null);
  }, []);

  return (
    <TimerCtx.Provider value={{ start, stop, timer }}>
      {children}
      {timer ? <RestBar timer={timer} onDone={() => { if (!fired.current) { fired.current = true; chime(); } }} stop={stop} start={start} /> : null}
    </TimerCtx.Provider>
  );
}

function RestBar({ timer, onDone, stop, start }: { timer: NonNullable<Timer>; onDone(): void; stop(): void; start(s: number, l: string): void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, Math.ceil((timer.endsAt - now) / 1000));
  useEffect(() => {
    if (left === 0) {
      onDone();
      const id = setTimeout(stop, 4000);
      return () => clearTimeout(id);
    }
  }, [left, onDone, stop]);
  const pct = Math.min(100, (1 - left / timer.total) * 100);
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, '0');

  return (
    <div role="timer" aria-live="off" className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 mx-auto w-full max-w-lg px-3">
      <div className="relative overflow-hidden rounded-2xl border border-primary/30 bg-card/95 shadow-2xl backdrop-blur">
        <div className="absolute inset-y-0 left-0 bg-primary/15 transition-[width] duration-300" style={{ width: `${pct}%` }} />
        <div className="relative flex items-center gap-3 px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{left === 0 ? 'Rest done' : 'Rest'}</div>
            <div className="truncate text-xs text-muted-foreground">{timer.label}</div>
          </div>
          <div className={`tabular text-3xl font-semibold tracking-tight ${left === 0 ? 'text-primary' : ''}`}>{mm}:{ss}</div>
          <button type="button" aria-label="Add 15 seconds" onClick={() => start(Math.max(1, left) + 15, timer.label)} className="grid size-11 place-items-center rounded-xl bg-secondary text-sm font-medium active:bg-accent">
            +15
          </button>
          <button type="button" aria-label={left === 0 ? 'Dismiss' : 'Skip rest'} onClick={stop} className="grid size-11 place-items-center rounded-xl bg-secondary active:bg-accent">
            {left === 0 ? <TimerReset className="size-5" /> : <SkipForward className="size-5" />}
          </button>
        </div>
      </div>
    </div>
  );
}
