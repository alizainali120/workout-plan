'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { browserClient } from '../supabase/browser';
import { DEMO_MODE } from '../supabase/env';
import type { Measurement } from '../metrics';
import type { ExerciseDef, Settings } from '../program/types';
import { demoData } from './demo';
import { clearLocal, enqueue, loadLocal, measurementKey, overlay, saveLocal, sessionKey } from './outbox';
import { OfflineError, applyOp, loadAll, seedIfNeeded } from './remote';
import type { AppData, Food, FoodLog, Op, SessionRecord, SetRecord } from './types';

type Status = 'loading' | 'ready' | 'error';

type Store = {
  status: Status;
  error: string | null;
  data: AppData | null;
  pending: number;
  syncing: boolean;
  online: boolean;
  syncError: string | null;
  email: string | null;
  saveSession(session: SessionRecord, sets: SetRecord[]): void;
  deleteSession(id: string): void;
  saveMeasurement(row: Measurement & { id: string }): void;
  deleteMeasurement(id: string): void;
  updateSettings(patch: Partial<Settings>): void;
  setStartWeight(exerciseId: string, weight: number | null): void;
  setSlotExercise(slotId: string, exerciseId: string): void;
  renameDay(id: number, name: string): void;
  addExercise(row: ExerciseDef): void;
  saveFood(row: Food): void;
  logFood(row: FoodLog): void;
  deleteFoodLog(id: string): void;
  syncNow(): Promise<void>;
  discardFailed(): void;
  signOut(): Promise<void>;
};

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}

/** Data is ready once the provider renders children. */
export function useData(): AppData {
  const { data } = useStore();
  if (!data) throw new Error('Data not loaded');
  return data;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AppData | null>(null);
  const [queue, setQueue] = useState<Op[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [online, setOnline] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  const account = useRef<string | null>(null);
  const sb = useRef<SupabaseClient | null>(null);
  const dataRef = useRef<AppData | null>(null);
  const queueRef = useRef<Op[]>([]);
  const flushing = useRef(false);

  const commit = useCallback((next: AppData, nextQueue: Op[]) => {
    dataRef.current = next;
    queueRef.current = nextQueue;
    setData(next);
    setQueue(nextQueue);
    if (account.current) void saveLocal(account.current, next, nextQueue).catch(() => {});
  }, []);

  const flush = useCallback(async () => {
    if (flushing.current || !navigator.onLine) return;
    flushing.current = true;
    setSyncing(true);
    try {
      while (queueRef.current.length > 0) {
        const op = queueRef.current[0];
        if (DEMO_MODE) {
          // Demo mode has no server: accept writes while "online".
        } else {
          await applyOp(sb.current!, op);
        }
        // Remove the op unless a newer edit replaced it while it was in flight.
        const q = queueRef.current.filter((o) => o !== op);
        commit(dataRef.current!, q);
      }
      setSyncError(null);
    } catch (e) {
      if (!(e instanceof OfflineError)) setSyncError(e instanceof Error ? e.message : String(e));
    } finally {
      flushing.current = false;
      setSyncing(false);
    }
  }, [commit]);

  const refresh = useCallback(async () => {
    if (DEMO_MODE || !sb.current || !navigator.onLine) return;
    try {
      await seedIfNeeded(sb.current);
      await flush();
      const server = await loadAll(sb.current);
      commit(overlay(server, queueRef.current), queueRef.current);
      setStatus('ready');
    } catch (e) {
      if (!dataRef.current) {
        setError(e instanceof Error ? e.message : String(e));
        setStatus('error');
      }
    }
  }, [commit, flush]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setOnline(navigator.onLine);
      if (DEMO_MODE) {
        account.current = 'demo';
        const local = await loadLocal('demo');
        if (cancelled) return;
        commit(local.data ?? demoData(), local.queue);
        setEmail('demo@example.com');
        setStatus('ready');
        void flush();
        return;
      }
      sb.current = browserClient();
      // getSession reads the stored session, so this works offline.
      const { data: auth } = await sb.current.auth.getSession();
      const user = auth.session?.user;
      if (!user) {
        window.location.replace('/login');
        return;
      }
      account.current = user.id;
      setEmail(user.email ?? null);
      const local = await loadLocal(user.id);
      if (cancelled) return;
      if (local.data) {
        commit(local.data, local.queue);
        setStatus('ready');
      } else {
        queueRef.current = local.queue;
      }
      await refresh();
    })().catch((e) => {
      setError(e instanceof Error ? e.message : String(e));
      setStatus('error');
    });
    return () => { cancelled = true; };
  }, [commit, flush, refresh]);

  useEffect(() => {
    const up = () => { setOnline(true); void refresh().then(flush); };
    const down = () => setOnline(false);
    const visible = () => { if (document.visibilityState === 'visible') void flush(); };
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    document.addEventListener('visibilitychange', visible);
    const timer = setInterval(() => { if (queueRef.current.length) void flush(); }, 20_000);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
      document.removeEventListener('visibilitychange', visible);
      clearInterval(timer);
    };
  }, [flush, refresh]);

  const mutate = useCallback((op: Op) => {
    const q = enqueue(queueRef.current, op);
    commit(overlay(dataRef.current!, [op]), q);
    void flush();
  }, [commit, flush]);

  const store = useMemo<Store>(() => ({
    status, error, data, pending: queue.length, syncing, online, syncError, email,
    saveSession: (session, sets) => mutate({ kind: 'session', key: sessionKey(session.id), session: { ...session, updated_at: new Date().toISOString() }, sets }),
    deleteSession: (id) => mutate({ kind: 'delete-session', key: sessionKey(id), id }),
    saveMeasurement: (row) => mutate({ kind: 'measurement', key: measurementKey(row.id), row }),
    deleteMeasurement: (id) => mutate({ kind: 'delete-measurement', key: measurementKey(id), id }),
    updateSettings: (patch) => mutate({ kind: 'settings', key: 'settings', patch }),
    setStartWeight: (id, w) => mutate({ kind: 'exercise-start', key: `start:${id}`, id, start_weight_lb: w }),
    setSlotExercise: (id, exercise_id) => mutate({ kind: 'slot-exercise', key: `slot:${id}`, id, exercise_id }),
    renameDay: (id, name) => mutate({ kind: 'day-name', key: `day:${id}`, id, name }),
    addExercise: (row) => mutate({ kind: 'exercise', key: `exercise:${row.id}`, row }),
    saveFood: (row) => mutate({ kind: 'food', key: `food:${row.id}`, row }),
    logFood: (row) => mutate({ kind: 'food-log', key: `food-log:${row.id}`, row }),
    deleteFoodLog: (id) => mutate({ kind: 'delete-food-log', key: `food-log:${id}`, id }),
    syncNow: async () => { await flush(); await refresh(); },
    discardFailed: () => {
      commit(dataRef.current!, queueRef.current.slice(1));
      setSyncError(null);
      void refresh();
    },
    signOut: async () => {
      if (account.current) await clearLocal(account.current);
      if (!DEMO_MODE) await sb.current?.auth.signOut();
      window.location.replace(DEMO_MODE ? '/' : '/login');
    },
  }), [status, error, data, queue.length, syncing, online, syncError, email, mutate, flush, refresh, commit]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

