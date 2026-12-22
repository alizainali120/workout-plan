'use client';
import { useState } from 'react';
import { Check, ChevronDown, PlayCircle, Repeat2, SkipForward, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { SlotAdvice } from '@/lib/coach';
import { useData, useStore } from '@/lib/data/store';
import type { SessionRecord, SetRecord } from '@/lib/data/types';
import { perSideFromTotal } from '@/lib/progression';
import { EXERCISE_GUIDES, demoSearchUrl } from '@/lib/program/guides';
import type { Slot } from '@/lib/program/schedule';
import { cn } from '@/lib/utils';
import { effortOf, fmt, formatSets, prefillFor } from '@/lib/workout';
import { ExercisePicker } from './exercise-picker';
import { useRestTimer } from './rest-timer';
import { Stepper } from './stepper';

type Draft = { perform?: string; rows?: { weight_lb: number | null; reps: number }[] };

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
  advice: SlotAdvice | null;
  easy?: boolean;
  /** Added to this workout rather than part of the plan: Skip becomes Remove. */
  extra?: boolean;
  skipped?: boolean;
  onSkip(skip: boolean): void;
  onToggle(): void;
  onDone(): void;
};

export function ExerciseCard({ session, slot, sets, open, advice, easy, extra, skipped, onSkip, onToggle, onDone }: Props) {
  const data = useData();
  const store = useStore();
  const timer = useRestTimer();
  const draftKey = `draft:${session.id}:${slot.id}`;
  const [draft, setDraftState] = useState<Draft>(() => (typeof window === 'undefined' ? {} : readDraft(draftKey)));
  const [showAlts, setShowAlts] = useState(false);
  const [picking, setPicking] = useState(false);

  const setDraft = (d: Draft) => {
    setDraftState(d);
    localStorage.setItem(draftKey, JSON.stringify(d));
  };

  const base = data.program.exercises[slot.exercise_id];
  const performedId = sets[0]?.performed_exercise_id ?? draft.perform ?? slot.exercise_id;
  const exercise = data.program.exercises[performedId] ?? base;
  const prefill = prefillFor(data, slot, exercise, session.id, easy);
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
  const effort = effortOf(session, performedId);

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
        form_ok: true,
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
    setPicking(false);
    setDraft({ ...draft, perform: id, rows: undefined });
    if (sets.length) persist(sets.map((s) => ({ ...s, performed_exercise_id: id })));
  };

  const repLabel = slot.rep_min === slot.rep_max ? `${slot.rep_min}` : `${slot.rep_min}–${slot.rep_max}`;
  const canQuickComplete = !complete && rows.every((r) => r.weight_lb !== null);
  // Alternates work both ways, so a slot switched to an alternate can switch back.
  const reverse = Object.values(data.program.exercises).filter((e) => e.default_alt_ids.includes(base.id)).map((e) => e.id);
  const alternates = [...new Set([base.id, ...base.default_alt_ids, ...reverse])].filter((id) => id !== performedId);
  const altName = advice?.kind === 'make-default' ? data.program.exercises[advice.alt]?.name : undefined;

  const skip = () => {
    if (sets.length) persist([]);
    localStorage.removeItem(draftKey);
    onSkip(true);
  };

  if (skipped) {
    return (
      <section className="flex items-center gap-3 rounded-3xl border border-dashed border-border px-4 py-3">
        <SkipForward className="size-4 shrink-0 text-muted-foreground" />
        <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">Skipped: {exercise.name}</p>
        <button type="button" onClick={() => onSkip(false)} className="h-9 shrink-0 rounded-xl px-3 text-sm font-medium text-primary active:bg-accent">Undo</button>
      </section>
    );
  }

  return (
    <section className={cn('rounded-3xl border bg-card transition-colors', complete ? 'border-primary/25' : 'border-border', open && 'ring-1 ring-primary/20')}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 p-4 text-left">
        <div className={cn('grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold', complete ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground')}>
          {complete ? <Check className="size-5" /> : slot.position}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="line-clamp-2 text-[17px] font-semibold leading-tight">{exercise.name}</h3>
          </div>
          <p className="tabular mt-0.5 text-sm text-muted-foreground">
            {slot.sets} × {repLabel}
            {prefill.suggestion.weight_lb === 0 ? ' · bodyweight' : prefill.suggestion.weight_lb !== null ? ` · ${fmt(prefill.suggestion.weight_lb)} lb` : ''}
            {doneCount > 0 && !complete ? ` · ${doneCount}/${slot.sets} done` : ''}
            {performedId !== base.id ? ' · swapped' : ''}
          </p>
        </div>
        <ChevronDown className={cn('size-5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>

      {complete ? (
        <div className="-mt-1 flex items-center gap-2 px-4 pb-3 text-sm">
          <span className="text-muted-foreground">Felt</span>
          {(['easy', 'right', 'hard'] as const).map((e) => (
            <button
              key={e}
              type="button"
              aria-pressed={effort === e}
              onClick={() => store.saveSession({ ...session, checklist: { ...session.checklist, [`effort:${performedId}`]: e } }, data.sets.filter((s) => s.session_id === session.id))}
              className={cn('h-8 rounded-full border px-3 capitalize', effort === e ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-foreground')}
            >
              {e === 'right' ? 'About right' : e}
            </button>
          ))}
        </div>
      ) : null}

      {open ? (
        <div className="space-y-3 px-4 pb-4">
          {advice?.kind === 'make-default' && altName ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-primary/10 p-3 text-sm">
              <span>You did {altName} the last {advice.times} times.</span>
              <button type="button" onClick={() => store.setSlotExercise(slot.id, advice.alt)} className="shrink-0 rounded-xl bg-primary px-3 py-2 font-semibold text-primary-foreground">Make default</button>
            </div>
          ) : advice?.kind === 'nudge' ? (
            <p className="rounded-2xl bg-amber-300/10 p-3 text-sm text-amber-200">Skipped the last {advice.times} times. This is a key lift, so swap it if the equipment is busy.</p>
          ) : advice?.kind === 'ask' ? (
            <div className="space-y-2 rounded-2xl bg-amber-300/10 p-3 text-sm">
              <p className="text-amber-200">Skipped the last {advice.times} times. Hide it for now, keep it, or use Swap below to replace it.</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => store.updateSettings({ delayed_swaps: [...data.settings.delayed_swaps, `hide:${slot.id}`] })} className="h-9 rounded-xl bg-amber-300/20 px-3 font-medium text-amber-100">Hide it</button>
                <button type="button" onClick={() => store.updateSettings({ delayed_swaps: [...data.settings.delayed_swaps, `keep:${slot.id}:${advice.times}`] })} className="h-9 rounded-xl px-3 font-medium text-muted-foreground">Keep</button>
              </div>
            </div>
          ) : advice?.kind === 'comeback' ? (
            <p className="rounded-2xl bg-amber-300/10 p-3 text-sm text-amber-200">Back after {advice.times} skips. Give it a go today.</p>
          ) : null}
          <div className="space-y-1.5 rounded-2xl bg-secondary/40 p-3 text-sm">
            {prefill.last ? (
              <p className="tabular"><span className="text-muted-foreground">Last time:</span> {formatSets(prefill.last.sets)}</p>
            ) : (
              <p className="text-muted-foreground">No history yet for this exercise.</p>
            )}
            <SuggestionLine kind={prefill.suggestion.kind} reason={prefill.suggestion.reason} />
            {exercise.form_cue ? <p className="text-xs text-muted-foreground">{exercise.form_cue}</p> : null}
          </div>
          <HowTo id={exercise.id} name={exercise.name} />

          <div className="space-y-2">
            <div className="grid grid-cols-[1.25rem_1.35fr_1fr_2.75rem] gap-2 px-0.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              <span>Set</span>
              <span className="text-center">{exercise.equipment === 'dumbbell' ? 'lb each' : exercise.equipment === 'bodyweight' ? 'lb added' : 'lb total'}</span>
              <span className="text-center">Reps</span>
              <span />
            </div>
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-[1.25rem_1.35fr_1fr_2.75rem] items-center gap-2">
                <span className="tabular text-center text-sm font-semibold text-muted-foreground">{i + 1}</span>
                <Stepper label={`set ${i + 1} weight`} value={r.weight_lb} step={step} onChange={(v) => editRow(i, { weight_lb: v })} />
                <Stepper label={`set ${i + 1} reps`} value={r.reps} step={1} integer min={0} max={100} onChange={(v) => editRow(i, { reps: v ?? 0 })} />
                <button
                  type="button"
                  onClick={() => toggleSet(i)}
                  disabled={!r.logged && r.weight_lb === null}
                  aria-label={r.logged ? `Undo set ${i + 1}` : `Complete set ${i + 1}`}
                  aria-pressed={!!r.logged}
                  className={cn('grid h-11 w-11 place-items-center rounded-2xl border transition-colors', r.logged ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-secondary/40 text-muted-foreground active:bg-accent')}
                >
                  <Check className="size-5" strokeWidth={3} />
                </button>
              </div>
            ))}
            {exercise.equipment === 'barbell' && rows[0].weight_lb !== null && rows[0].weight_lb >= 45 ? (
              <p className="tabular px-1 text-xs text-muted-foreground">45 lb bar + {fmt(perSideFromTotal(rows[0].weight_lb))} lb per side</p>
            ) : null}
          </div>

          {canQuickComplete ? (
            <button type="button" onClick={sameAsLastTime} className="h-12 w-full rounded-2xl bg-primary font-semibold text-primary-foreground active:opacity-90">
              {prefill.last ? 'Same as last time' : 'Log all sets'}
            </button>
          ) : null}

          <div className="flex justify-between">
            <button type="button" onClick={skip} className="flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-muted-foreground active:bg-accent">
              {extra ? <><Trash2 className="size-4" /> Remove</> : <><SkipForward className="size-4" /> Skip</>}
            </button>
            {!extra ? (
              <button type="button" onClick={() => { setShowAlts((v) => !v); setPicking(false); }} className="flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-primary active:bg-accent">
                <Repeat2 className="size-4" /> Swap
              </button>
            ) : null}
          </div>

          {showAlts && !picking ? (
            <div className="grid gap-2">
              {alternates.map((id) => (
                <button key={id} type="button" onClick={() => swap(id)} className="flex h-12 items-center justify-between rounded-2xl border border-border px-4 text-left text-sm active:bg-accent">
                  <span>{data.program.exercises[id]?.name ?? id}</span>
                  {id === base.id ? <Badge variant="secondary">Program</Badge> : null}
                </button>
              ))}
              <button type="button" onClick={() => setPicking(true)} className="flex h-12 items-center rounded-2xl px-4 text-left text-sm font-medium text-primary active:bg-accent">
                Something else…
              </button>
            </div>
          ) : null}
          {picking ? <ExercisePicker title="Swap for" exclude={[performedId]} onPick={swap} onClose={() => { setPicking(false); setShowAlts(false); }} /> : null}
        </div>
      ) : null}
    </section>
  );
}

function SuggestionLine({ kind, reason }: { kind: string; reason: string }) {
  const color = kind === 'increase' ? 'text-primary' : kind === 'decrease' ? 'text-amber-300' : 'text-foreground/80';
  return <p className={cn('text-sm', color)}>{reason}</p>;
}

/** Picture, equipment substitutes and a demo video for the exercise being done. */
function HowTo({ id, name }: { id: string; name: string }) {
  const guide = EXERCISE_GUIDES[id];
  return (
    <div className="space-y-2">
      {guide?.image ? (
        // A plain img: the drawing is a static SVG that the service worker keeps for offline use.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={guide.image} alt={`${name}: start and finish positions`} width={340} height={190} className="w-full rounded-2xl" />
      ) : null}
      {guide?.instead ? <p className="text-xs text-muted-foreground"><span className="font-medium text-foreground">Different equipment?</span> {guide.instead}</p> : null}
      <a
        href={guide?.video?.url ?? demoSearchUrl(name)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex h-9 items-center gap-1.5 rounded-xl px-2 text-sm font-medium text-primary active:bg-accent"
      >
        <PlayCircle className="size-4" />
        {guide?.video ? `Watch a demo (${guide.video.by})` : 'Find a demo video'}
      </a>
    </div>
  );
}
