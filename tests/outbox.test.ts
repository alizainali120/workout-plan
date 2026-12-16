import { describe, expect, it } from 'vitest';
import { enqueue, overlay } from '@/lib/data/outbox';
import { demoData } from '@/lib/data/demo';
import type { Op, SessionRecord, SetRecord } from '@/lib/data/types';

const session = (id: string, notes = ''): SessionRecord => ({
  id, date: '2025-01-06', program_day_id: 1, program_week: 1, started_at: '2025-01-06T12:00:00Z', finished_at: null,
  is_trainer_session: false, low_recovery: false, notes, checklist: {}, updated_at: '2025-01-06T12:00:00Z',
});
const set = (sessionId: string, n: number): SetRecord => ({
  client_id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, session_id: sessionId, program_exercise_id: 'mon-bench',
  performed_exercise_id: 'bench-press', set_number: n, weight_lb: 135, reps: 8, form_ok: true, logged_at: '2025-01-06T12:05:00Z',
});
const op = (id: string, sets: SetRecord[], notes = ''): Op => ({ kind: 'session', key: `session:${id}`, session: session(id, notes), sets });

describe('offline outbox', () => {
  it('coalesces repeated edits of one session into a single pending write', () => {
    let q: Op[] = [];
    q = enqueue(q, op('a', [set('a', 1)]));
    q = enqueue(q, op('a', [set('a', 1), set('a', 2)]));
    q = enqueue(q, op('b', []));
    expect(q).toHaveLength(2);
    expect(q.find((o) => o.key === 'session:a')).toMatchObject({ sets: [{ set_number: 1 }, { set_number: 2 }] });
  });

  it('a delete supersedes a pending upsert', () => {
    const q = enqueue(enqueue([], op('a', [set('a', 1)])), { kind: 'delete-session', key: 'session:a', id: 'a' });
    expect(q).toEqual([{ kind: 'delete-session', key: 'session:a', id: 'a' }]);
  });

  it('merges settings patches', () => {
    const q = enqueue(enqueue([], { kind: 'settings', key: 'settings', patch: { low_recovery_mode: true } }), { kind: 'settings', key: 'settings', patch: { delayed_swaps: ['rdl'] } });
    expect(q).toEqual([{ kind: 'settings', key: 'settings', patch: { low_recovery_mode: true, delayed_swaps: ['rdl'] } }]);
  });

  it('overlays pending writes on a fresh server snapshot without duplicating sets', () => {
    const server = demoData();
    const id = server.sessions[0].id;
    const before = server.sets.length;
    const existing = server.sets.filter((s) => s.session_id === id);
    const merged = overlay(server, [op(id, existing.slice(0, 1), 'edited')]);
    expect(merged.sessions.find((s) => s.id === id)?.notes).toBe('edited');
    expect(merged.sets.length).toBe(before - existing.length + 1);
    expect(new Set(merged.sets.map((s) => s.client_id)).size).toBe(merged.sets.length);
  });
});
