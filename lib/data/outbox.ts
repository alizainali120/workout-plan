import { openDB, type IDBPDatabase } from 'idb';
import type { AppData, Op } from './types';

/**
 * Per-account offline storage: the last known data snapshot and an outbox of
 * pending writes. Each op has a `key`; a newer op with the same key replaces
 * the older one, so a session edited ten times offline syncs once.
 */

export function enqueue(queue: Op[], op: Op): Op[] {
  const rest = queue.filter((o) => o.key !== op.key);
  // Deleting a session or measurement supersedes any pending upsert of it.
  if (op.kind === 'delete-session') return [...rest.filter((o) => !(o.kind === 'session' && o.session.id === op.id)), op];
  if (op.kind === 'delete-measurement') return [...rest.filter((o) => !(o.kind === 'measurement' && o.row.id === op.id)), op];
  if (op.kind === 'settings') {
    const prev = queue.find((o) => o.key === op.key);
    if (prev?.kind === 'settings') return [...rest, { ...op, patch: { ...prev.patch, ...op.patch } }];
  }
  return [...rest, op];
}

export const sessionKey = (id: string) => `session:${id}`;
export const measurementKey = (id: string) => `measurement:${id}`;

type Schema = { kv: { key: string; value: unknown } };

const dbs = new Map<string, Promise<IDBPDatabase<Schema>>>();

function db(accountId: string) {
  let p = dbs.get(accountId);
  if (!p) {
    p = openDB<Schema>(`fitness-${accountId}`, 1, {
      upgrade(d) {
        d.createObjectStore('kv');
      },
    });
    dbs.set(accountId, p);
  }
  return p;
}

export async function loadLocal(accountId: string): Promise<{ data: AppData | null; queue: Op[] }> {
  const d = await db(accountId);
  const [data, queue] = await Promise.all([d.get('kv', 'data'), d.get('kv', 'queue')]);
  return { data: (data as AppData | undefined) ?? null, queue: (queue as Op[] | undefined) ?? [] };
}

export async function saveLocal(accountId: string, data: AppData, queue: Op[]): Promise<void> {
  const d = await db(accountId);
  const tx = d.transaction('kv', 'readwrite');
  await Promise.all([tx.store.put(data, 'data'), tx.store.put(queue, 'queue'), tx.done]);
}

export async function clearLocal(accountId: string): Promise<void> {
  const d = await db(accountId);
  d.close();
  dbs.delete(accountId);
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(`fitness-${accountId}`);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}

/** Applies pending writes over a fresh server snapshot so unsynced edits are never lost. */
export function overlay(server: AppData, queue: Op[]): AppData {
  let { sessions, sets, measurements, settings, program, foods, foodLogs } = server;
  for (const op of queue) {
    switch (op.kind) {
      case 'session':
        sessions = [...sessions.filter((s) => s.id !== op.session.id), op.session];
        sets = [...sets.filter((s) => s.session_id !== op.session.id), ...op.sets];
        break;
      case 'delete-session':
        sessions = sessions.filter((s) => s.id !== op.id);
        sets = sets.filter((s) => s.session_id !== op.id);
        break;
      case 'measurement':
        measurements = [...measurements.filter((m) => m.id !== op.row.id), op.row];
        break;
      case 'delete-measurement':
        measurements = measurements.filter((m) => m.id !== op.id);
        break;
      case 'settings':
        settings = { ...settings, ...op.patch };
        break;
      case 'exercise-start': {
        const ex = program.exercises[op.id];
        if (ex) program = { ...program, exercises: { ...program.exercises, [op.id]: { ...ex, start_weight_lb: op.start_weight_lb } } };
        break;
      }
      case 'day-name':
        program = { ...program, days: program.days.map((d) => (d.weekday === op.id ? { ...d, name: op.name } : d)) };
        break;
      case 'exercise':
        program = { ...program, exercises: { ...program.exercises, [op.row.id]: op.row } };
        break;
      case 'food':
        foods = [...foods.filter((f) => f.id !== op.row.id), op.row];
        break;
      case 'food-log':
        foodLogs = [...foodLogs.filter((l) => l.id !== op.row.id), op.row];
        break;
      case 'delete-food-log':
        foodLogs = foodLogs.filter((l) => l.id !== op.id);
        break;
      case 'slot-exercise':
        program = { ...program, programExercises: program.programExercises.map((pe) => (pe.id === op.id ? { ...pe, exercise_id: op.exercise_id } : pe)) };
        break;
    }
  }
  return { ...server, sessions, sets, measurements, settings, program, foods, foodLogs };
}
