'use client';
import { useState } from 'react';
import { Check, ChevronDown, Info, Repeat2, Star } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { useData, useStore } from '@/lib/data/store';
import type { SessionRecord, SetRecord } from '@/lib/data/types';
import { perSideFromTotal } from '@/lib/progression';
import type { Slot } from '@/lib/program/schedule';
import { cn } from '@/lib/utils';
import { fmt, formatSets, prefillFor } from '@/lib/workout';
import { useRestTimer } from './rest-timer';
import { Stepper } from './stepper';

type Draft = { perform?: string; rows?: { weight_lb: number | null; reps: number }[]; formOk?: boolean };

function readDraft(key: string): Draft {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') as Draft;
  } catch {
    return {};
  }
}

type Props = {
  session: SessionRecord;
  slot: Slot;
  sets: SetRecord[];
  open: boolean;
  onToggle(): void;
  onDone(): void;
  locked: boolean;
};

export function ExerciseCard({ session, slot, sets, open, onToggle, onDone, locked }: Props) {
  const data = useData();
  const store = useStore();
  const timer = useRestTimer();
  const draftKey = `draft:${session.id}:${slot.id}`;
  const [draft, setDraftState] = useState<Draft>(() => (typeof window === 'undefined' ? {} : readDraft(draftKey)));
  const [showAlts, setShowAlts] = useState(false);

  const setDraft = (d: Draft) => {
    setDraftState(d);
    localStorage.setItem(draftKey, JSON.stringify(d));
  };

  const base = data.program.exercises[slot.exercise_id];
  const performedId = sets[0]?.performed_exercise_id ?? draft.perform ?? slot.exercise_id;
  const exercise = data.program.exercises[performedId] ?? base;
  const tracked = base.is_tracked;
  const prefill = prefillFor(data, slot, exercise, session.id);
  const formOk = sets[0]?.form_ok ?? draft.formOk ?? true;
  const step = exercise.increment_lb;

  const rows = Array.from({ length: slot.sets }, (_, i) => {
    const logged = sets.find((s) => s.set_number === i + 1);
    const d = draft.rows?.[i];
    return {
      logged,
      weight_lb: logged ? Number(logged.weight_lb) : d?.weight_lb ?? prefill.rows[i].weight_lb,
      reps: logged ? logged.reps : d?.reps ?? prefill.rows[i].reps,
    };
  });
  const doneCount = rows.filter((r) => r.logged).length;
  const complete = doneCount >= slot.sets;

  const persist = (next: SetRecord[]) => store.saveSession(session, [...data.sets.filter((s) => s.session_id === session.id && s.program_exercise_id !== slot.id), ...next]);

  const editRow = (i: number, patch: Partial<{ weight_lb: number | null; reps: number }>) => {
    const logged = rows[i].logged;
    if (logged) {
      persist(sets.map((s) => (s.client_id === logged.client_id ? { ...s, reps: patch.reps ?? s.reps, weight_lb: patch.weight_lb ?? s.weight_lb } : s)));
      return;
    }
    const nextRows = rows.map((r, j) => ({ weight_lb: r.weight_lb, reps: r.reps, ...(j === i ? patch : {}) }));
    // Changing set 1's weight carries to later sets that have not been touched.
    if (i === 0 && patch.weight_lb !== undefined) {
      for (let j = 1; j < nextRows.length; j++) if (!rows[j].logged && draft.rows?.[j]?.weight_lb === undefined) nextRows[j].weight_lb = patch.weight_lb;
    }
    setDraft({ ...draft, rows: nextRows });
  };

  const record = (indexes: number[]) => {
    const now = new Date().toISOString();
    const added: SetRecord[] = indexes
      .filter((i) => rows[i].weight_lb !== null)
      .map((i) => ({
        client_id: crypto.randomUUID(),
        session_id: session.id,
        program_exercise_id: slot.id,
        performed_exercise_id: performedId,
        set_number: i + 1,
        weight_lb: rows[i].weight_lb!,
        reps: rows[i].reps,
        form_ok: formOk,
        logged_at: now,
      }));
    if (!added.length) return;
    // Correct a stale starting weight for next time once the first set is logged.
    if (!prefill.last && exercise.start_weight_lb !== null && added[0].weight_lb !== exercise.start_weight_lb) {
      store.setStartWeight(exercise.id, added[0].weight_lb);
    }
    persist([...sets, ...added]);
    return added.length;
  };

  const toggleSet = (i: number) => {
    const logged = rows[i].logged;
    if (logged) {
      persist(sets.filter((s) => s.client_id !== logged.client_id));
      return;
    }
    if (rows[i].weight_lb === null) return;
    record([i]);
    const willComplete = doneCount + 1 >= slot.sets;
    timer.start(slot.rest_seconds, willComplete ? `Next exercise after ${exercise.name}` : `${exercise.name} · set ${i + 2}`);
    if (willComplete) onDone();
  };

  const sameAsLastTime = () => {
    const missing = rows.map((r, i) => (r.logged ? -1 : i)).filter((i) => i >= 0);
    if (record(missing)) {
      timer.start(slot.rest_seconds, `Next exercise after ${exercise.name}`);
      onDone();
    }
  };

  const swap = (id: string) => {
    setShowAlts(false);
    setDraft({ ...draft, perform: id, rows: undefined });
    if (sets.length) persist(sets.map((s) => ({ ...s, performed_exercise_id: id })));
  };

  const setForm = (ok: boolean) => {
    setDraft({ ...draft, formOk: ok });
    if (sets.length) persist(sets.map((s) => ({ ...s, form_ok: ok })));
  };

  const repLabel = slot.rep_min === slot.rep_max ? `${slot.rep_min}` : `${slot.rep_min}–${slot.rep_max}`;
  const canQuickComplete = !tracked && !complete && rows.every((r) => r.weight_lb !== null);
  const alternates = [base.id, ...base.default_alt_ids].filter((id) => id !== performedId);

  return (
    <section className={cn('rounded-3xl border bg-card transition-colors', complete ? 'border-primary/25' : 'border-border', open && 'ring-1 ring-primary/20')}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 p-4 text-left">
        <div className={cn('grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold', complete ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground')}>
          {complete ? <Check className="size-5" /> : slot.position}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[17px] font-semibold leading-tight">{exercise.name}</h3>
            {tracked ? <Star className="size-4 shrink-0 fill-primary text-primary" aria-label="Tracked lift" /> : null}
          </div>
          <p className="tabular mt-0.5 text-sm text-muted-foreground">
            {slot.sets} × {repLabel}
            {prefill.suggestion.weight_lb !== null ? ` · ${fmt(prefill.suggestion.weight_lb)} lb` : ''}
            {doneCount > 0 && !complete ? ` · ${doneCount}/${slot.sets} done` : ''}
            {performedId !== base.id ? ' · swapped' : ''}
          </p>
        </div>
        <ChevronDown className={cn('size-5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>

      {open ? (
        <div className="space-y-3 px-4 pb-4">
          <div className="space-y-1.5 rounded-2xl bg-secondary/40 p-3 text-sm">
            {prefill.last ? (
              <p className="tabular"><span className="text-muted-foreground">Last time:</span> {formatSets(prefill.last.sets)}</p>
            ) : (
              <p className="text-muted-foreground">No history yet for this exercise.</p>
            )}
            <SuggestionLine kind={prefill.suggestion.kind} reason={prefill.suggestion.reason} />
            {!prefill.last && exercise.start_note ? <p className="text-xs text-muted-foreground">{exercise.start_note}</p> : null}
            {exercise.form_cue ? (
              <p className="flex gap-1.5 text-xs text-muted-foreground"><Info className="mt-0.5 size-3.5 shrink-0" />{exercise.form_cue}</p>
            ) : null}
          </div>

          {tracked ? (
            <p className="text-xs font-medium text-primary">Tracked lift: log your top set (weight × reps) before finishing.</p>
          ) : null}

          <div className="space-y-2">
            <div className="grid grid-cols-[1.75rem_1fr_1fr_3rem] gap-2 px-0.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              <span>Set</span>
              <span className="text-center">{exercise.equipment === 'dumbbell' ? 'lb each' : 'lb total'}</span>
              <span className="text-center">Reps</span>
              <span />
            </div>
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-[1.75rem_1fr_1fr_3rem] items-center gap-2">
                <span className="tabular text-center text-sm font-semibold text-muted-foreground">{i + 1}</span>
                <Stepper label={`set ${i + 1} weight`} value={r.weight_lb} step={step} onChange={(v) => editRow(i, { weight_lb: v })} disabled={locked} />
                <Stepper label={`set ${i + 1} reps`} value={r.reps} step={1} integer min={0} max={100} onChange={(v) => editRow(i, { reps: v ?? 0 })} disabled={locked} />
                <button
                  type="button"
                  onClick={() => toggleSet(i)}
                  disabled={locked || (!r.logged && r.weight_lb === null)}
                  aria-label={r.logged ? `Undo set ${i + 1}` : `Complete set ${i + 1}`}
                  aria-pressed={!!r.logged}
                  className={cn('grid h-11 w-12 place-items-center rounded-2xl border transition-colors', r.logged ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-secondary/40 text-muted-foreground active:bg-accent')}
                >
                  <Check className="size-5" strokeWidth={3} />
                </button>
              </div>
            ))}
            {exercise.equipment === 'barbell' && rows[0].weight_lb !== null && rows[0].weight_lb >= 45 ? (
              <p className="tabular px-1 text-xs text-muted-foreground">45 lb bar + {fmt(perSideFromTotal(rows[0].weight_lb))} lb per side</p>
            ) : null}
          </div>

          {canQuickComplete && !locked ? (
            <button type="button" onClick={sameAsLastTime} className="h-12 w-full rounded-2xl bg-primary font-semibold text-primary-foreground active:opacity-90">
              {prefill.last ? 'Same as last time' : 'Complete all sets'}
            </button>
          ) : null}

          <div className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Switch checked={formOk} onCheckedChange={setForm} disabled={locked} aria-label="Form felt good" />
              Form felt good
            </label>
            <button type="button" onClick={() => setShowAlts((v) => !v)} disabled={locked} className="flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-primary active:bg-accent">
              <Repeat2 className="size-4" /> Swap
            </button>
          </div>

          {showAlts ? (
            <div className="grid gap-2">
              {alternates.map((id) => (
                <button key={id} type="button" onClick={() => swap(id)} className="flex h-12 items-center justify-between rounded-2xl border border-border px-4 text-left text-sm active:bg-accent">
                  <span>{data.program.exercises[id]?.name ?? id}</span>
                  {id === base.id ? <Badge variant="secondary">Program</Badge> : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function SuggestionLine({ kind, reason }: { kind: string; reason: string }) {
  const color = kind === 'increase' ? 'text-primary' : kind === 'decrease' ? 'text-amber-300' : 'text-foreground/80';
  return <p className={cn('text-sm', color)}>{reason}</p>;
}
