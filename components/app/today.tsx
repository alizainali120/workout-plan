'use client';
import { useState } from 'react';
import { ArrowLeftRight, Check, Moon, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import { useData, useStore } from '@/lib/data/store';
import type { CardioLog, SessionRecord } from '@/lib/data/types';
import { todayIn } from '@/lib/dates';
import { CARDIO_EXTRAS, TRAVEL_ABS } from '@/lib/program/data';
import { FIELDS, getLog, logKey, offPlan, summary, walkAdvice, walkHistory, type CardioKind } from '@/lib/cardio';
import { finishersFor, pendingChanges, programWeek, slotsFor, type Slot } from '@/lib/program/schedule';
import { CARDIO_ID, CORE_ID, GYM_ROTATION, HOME_ID, PICKER_ORDER, daysSince, recommend, upcoming } from '@/lib/rotation';
import { cn } from '@/lib/utils';
import { weekAverage } from '@/lib/food';
import { fmt, prefillFor, sessionCounts, trainingStart } from '@/lib/workout';
import { insights, slotAdvice, slotOutcomes, type SlotAdvice } from '@/lib/coach';
import { PhotoCheckCard, WaistCheckCard } from './body-forms';
import { sessionKcal } from '@/lib/energy';
import { tipFor } from '@/lib/tips';
import { ExerciseCard } from './exercise-card';
import { ExercisePicker } from './exercise-picker';

const shortName = (name: string) => name.split(':')[0].trim();
const isGym = (id: number) => (GYM_ROTATION as readonly number[]).includes(id);

export function Today() {
  const data = useData();
  const store = useStore();
  const { settings, program } = data;
  const tz = settings.timezone;
  const today = todayIn(tz);
  const week = programWeek(today, trainingStart(data, today));
  const choiceKey = `workout:${today}`;
  const [choice, setChoice] = useState<number | null>(() => {
    if (typeof window === 'undefined') return null;
    const v = Number(localStorage.getItem(choiceKey));
    return Number.isInteger(v) && v > 0 ? v : null;
  });
  const easyKey = `easy:${today}`;
  const [easyLocal, setEasyLocal] = useState(() => typeof window !== 'undefined' && localStorage.getItem(easyKey) === '1');
  const [changing, setChanging] = useState(false);
  const [adding, setAdding] = useState(false);
  const [other, setOther] = useState(false);
  const [openSlot, setOpenSlot] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [shown, setShown] = useState<Set<string>>(new Set());

  const dayIds = PICKER_ORDER.filter((id) => program.days.some((d) => d.weekday === id));
  const todays = data.sessions.filter((s) => s.date === today).sort((a, b) => b.started_at.localeCompare(a.started_at));
  const recommended = recommend(data, today);
  const workoutId =
    (choice && dayIds.includes(choice) ? choice : null) ??
    todays.find((s) => !s.finished_at)?.program_day_id ??
    // A run or swim logged on the side does not replace today's workout.
    todays.find((s) => s.program_day_id !== CARDIO_ID)?.program_day_id ??
    recommended;

  const day = program.days.find((d) => d.weekday === workoutId)!;
  const liftDay = day.kind === 'lift';
  const session = todays.find((s) => s.program_day_id === workoutId);
  const sessionLow = session?.low_recovery ?? (settings.low_recovery_mode && workoutId !== HOME_ID);
  // Easy day (tired): one set fewer, no weight increases, no HIIT.
  const easy = session ? !!session.checklist['mode:easy'] : easyLocal;
  const slots = slotsFor(program, workoutId, week, { delayed_swaps: settings.delayed_swaps, low_recovery_mode: sessionLow })
    .map((sl) => (easy ? { ...sl, sets: Math.max(2, sl.sets - 1) } : sl));
  const sessionSets = session ? data.sets.filter((s) => s.session_id === session.id) : [];
  const checklist = session?.checklist ?? {};
  const walkTip = walkAdvice(walkHistory(data, session?.id));
  // Walk advice comes from your history rather than fixed text.
  const finishers: Item[] = finishersFor(day, week, sessionLow).filter((f) => !(easy && f.kind === 'hiit' && day.kind === 'lift')).map((f) =>
    f.kind === 'walk' && !f.easy && !sessionLow ? { ...f, detail: walkTip.text, warn: walkTip.warn, target: walkTip.target } : f,
  );
  const abs = day.abs_json.map((a) => ({ id: a.id, title: (sessionLow && TRAVEL_ABS[workoutId]?.[a.id]) || a.label }));
  const addedCardio: Item[] = CARDIO_EXTRAS.filter((c) => c.id in checklist).map((c) => ({ ...c, kind: CARDIO_KIND[c.id] ?? 'other' }));
  const checkItems: Item[] = [...abs, ...finishers, ...addedCardio];
  const changes = isGym(workoutId) && !sessionLow ? pendingChanges(week, settings.delayed_swaps) : [];
  // Advice from past sessions; none in travel mode, where the exercises differ.
  const advice = new Map<string, SlotAdvice | null>(
    slots.map((sl) => [sl.id, sessionLow ? null : slotAdvice(slotOutcomes(data, sl, session?.id), program.exercises[sl.exercise_id].is_tracked, settings.delayed_swaps, sl.id)]),
  );
  const isHidden = (sl: Slot) =>
    advice.get(sl.id)?.kind === 'hidden' && !shown.has(sl.id) && !sessionSets.some((s) => s.program_exercise_id === sl.id);
  const visible = slots.filter((sl) => !isHidden(sl));
  const hidden = slots.filter(isHidden);

  // Exercises added to this session, kept in its checklist as extra:<exercise id>.
  const extraIds = [
    ...new Set([
      ...Object.keys(checklist).filter((k) => k.startsWith('extra:') && checklist[k]).map((k) => k.slice(6)),
      ...sessionSets.filter((s) => s.program_exercise_id.startsWith('extra-')).map((s) => s.program_exercise_id.slice(6)),
    ]),
  ].filter((id) => program.exercises[id]);
  const extraSlots: Slot[] = extraIds.map((id, i) => ({
    id: `extra-${id}`, weekday: workoutId, exercise_id: id, position: slots.length + i + 1, sets: 3,
    rep_min: 8, rep_max: program.exercises[id].equipment === 'bodyweight' ? 15 : 12, rest_seconds: 90,
    active_from_week: 1, active_to_week: null, swap_key: null,
  }));
  const cards = [...visible, ...extraSlots];
  const skippedIds = new Set(Object.keys(checklist).filter((k) => k.startsWith('skip:') && checklist[k]).map((k) => k.slice(5)));

  const tips = insights(data, today, weekAverage(data.foodLogs, today)?.kcal ?? null);
  const firstOpen = cards.find((sl) => !skippedIds.has(sl.id) && sessionSets.filter((s) => s.program_exercise_id === sl.id).length < sl.sets)?.id ?? null;
  const activeSlot = openSlot === null ? firstOpen : openSlot;

  const newSession = (patch: Partial<SessionRecord> = {}): SessionRecord => {
    const now = new Date().toISOString();
    return {
      id: crypto.randomUUID(), date: today, program_day_id: workoutId, program_week: week || 1, started_at: now, finished_at: null,
      is_trainer_session: false, low_recovery: sessionLow, notes: '', updated_at: now, ...patch,
      checklist: { ...(easy ? { 'mode:easy': true } : {}), ...patch.checklist },
    };
  };

  const start = () => {
    store.saveSession(newSession(), []);
    setOpenSlot(null);
  };

  const update = (patch: Partial<SessionRecord>) => {
    if (session) store.saveSession({ ...session, ...patch }, data.sets.filter((s) => s.session_id === session.id));
  };

  const setChecks = (patch: Record<string, boolean | CardioLog>) => {
    if (!session) return store.saveSession(newSession({ checklist: patch }), []);
    update({ checklist: { ...session.checklist, ...patch } });
  };

  const toggleItem = (id: string) => {
    // On cardio and rest days, ticking an item records the day.
    if (!session) return store.saveSession(newSession({ finished_at: new Date().toISOString(), checklist: { [id]: true } }), []);
    update({ checklist: { ...session.checklist, [id]: !session.checklist[id] } });
  };

  const saveLog = (it: Item, log: CardioLog) => {
    const patch = { [it.id]: true, [logKey(it.id)]: { ...log, easy: it.easy || undefined } };
    if (!session) store.saveSession(newSession({ finished_at: liftDay ? null : new Date().toISOString(), checklist: patch }), []);
    else update({ checklist: { ...session.checklist, ...patch } });
    const warn = offPlan(log);
    if (warn) toast.warning(warn, { duration: 10000 });
    else toast.success('Saved');
  };

  const setEasy = (v: boolean) => {
    localStorage.setItem(easyKey, v ? '1' : '0');
    setEasyLocal(v);
    if (session) setChecks({ 'mode:easy': v });
  };

  /** A run, swim or ride on its own, kept in today's Run or cardio session. */
  const saveOther = (id: string, log: CardioLog) => {
    const patch = { [id]: true, [logKey(id)]: log };
    const existing = todays.find((s) => s.program_day_id === CARDIO_ID);
    if (existing) store.saveSession({ ...existing, checklist: { ...existing.checklist, ...patch } }, data.sets.filter((s) => s.session_id === existing.id));
    else store.saveSession(newSession({ program_day_id: CARDIO_ID, low_recovery: false, finished_at: new Date().toISOString(), checklist: patch }), []);
    setOther(false);
    const warn = offPlan(log);
    if (warn) toast.warning(warn, { duration: 10000 });
    else toast.success('Saved');
  };

  const pick = (id: number) => {
    // Drop an empty, unfinished session of the workout being replaced.
    if (session && id !== workoutId && !session.finished_at && !sessionSets.length) store.deleteSession(session.id);
    localStorage.setItem(choiceKey, String(id));
    setChoice(id);
    setChanging(false);
    setOpenSlot(null);
  };

  const addExercise = (id: string) => {
    setChecks({ [`extra:${id}`]: true });
    setAdding(false);
    setOpenSlot(`extra-${id}`);
  };

  const skipSlot = (slot: Slot, skip: boolean) => {
    if (slot.id.startsWith('extra-')) setChecks({ [`extra:${slot.exercise_id}`]: false });
    else setChecks({ [`skip:${slot.id}`]: skip });
    if (skip) setOpenSlot(null);
  };

  const finish = () => {
    if (!session) return;
    update({ finished_at: new Date().toISOString() });
    for (const sl of cards) localStorage.removeItem(`draft:${session.id}:${sl.id}`);
    toast.success('Workout saved');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const discard = () => {
    if (!session) return;
    store.deleteSession(session.id);
    setConfirmDiscard(false);
  };

  const kcal = session ? sessionKcal(data, session) : 0;
  const minutes = session?.finished_at ? Math.round((Date.parse(session.finished_at) - Date.parse(session.started_at)) / 60000) : 0;
  const next = upcoming(data, today, workoutId).map((id) => program.days.find((d) => d.weekday === id)?.name).filter(Boolean) as string[];
  const alsoToday = [...new Map(todays.filter((s) => s.program_day_id !== workoutId && sessionCounts(s, data.sets)).map((s) => [s.program_day_id, s])).values()];
  const label = session?.finished_at ? 'Done today' : workoutId === recommended && !todays.length ? 'Up next' : 'Today';

  return (
    <div className="space-y-4">
      <header className="space-y-2 pt-1">
        <p className="text-sm font-medium text-muted-foreground">
          {label}
          {sessionLow && liftDay ? <span className="text-primary"> · Hotel gym</span> : null}
          {easy && liftDay ? <span className="text-sky-300"> · Easy day</span> : null}
        </p>
        <div className="flex items-start gap-3">
          <h1 className="min-w-0 flex-1 text-2xl font-bold leading-tight tracking-tight">{day.name}</h1>
          <button
            type="button"
            onClick={() => setChanging((v) => !v)}
            aria-expanded={changing}
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-secondary px-3 text-sm font-medium active:bg-accent"
          >
            <ArrowLeftRight className="size-4" /> Change
          </button>
        </div>
        <p className="text-sm text-muted-foreground">Then {next.map(shortName).join(' → ')}</p>
        {alsoToday.length ? (
          <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
            Also today:
            {alsoToday.map((s) => (
              <button key={s.id} type="button" onClick={() => pick(s.program_day_id)} className="flex h-8 items-center gap-1 rounded-full bg-primary/10 px-3 font-medium text-primary">
                <Check className="size-3.5" /> {shortName(program.days.find((d) => d.weekday === s.program_day_id)?.name ?? '')}
              </button>
            ))}
          </p>
        ) : null}
        {!other ? (
          <button type="button" onClick={() => setOther(true)} className="flex items-center gap-1 text-sm font-medium text-primary">
            <Plus className="size-4" /> Log something else (run, bike, swim, home)
          </button>
        ) : null}
      </header>

      {other ? (
        <OtherActivity
          onSave={saveOther}
          onPick={(id) => { setOther(false); pick(id); }}
          onClose={() => setOther(false)}
        />
      ) : null}

      {changing ? <WorkoutPicker ids={dayIds} current={workoutId} recommended={recommended} today={today} easy={easy} onEasy={setEasy} onPick={pick} /> : null}

      <WaistCheckCard />
      <PhotoCheckCard />

      {tips.map((t) => (
        <p key={t.text} className={cn('rounded-2xl px-4 py-3 text-sm', t.tone === 'good' ? 'bg-primary/10 text-primary' : 'bg-amber-300/10 text-amber-200')}>{t.text}</p>
      ))}

      {changes.map((c) => (
        <div key={c.key} className="space-y-2 rounded-2xl bg-primary/10 px-4 py-3 text-sm">
          <p><span className="font-semibold text-primary">Ready to switch?</span> {c.title}</p>
          <p className="text-muted-foreground">{c.cue}</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => store.updateSettings({ delayed_swaps: [...settings.delayed_swaps, `ok:${c.key}`] })} className="h-9 rounded-xl bg-primary px-3 font-medium text-primary-foreground">Switch</button>
            <button type="button" onClick={() => store.updateSettings({ delayed_swaps: [...settings.delayed_swaps, `later:${c.key}:${week}`] })} className="h-9 rounded-xl px-3 font-medium text-muted-foreground">Not yet</button>
          </div>
        </div>
      ))}

      {day.kind === 'rest' ? (
        <div className="space-y-3">
          <div className="flex items-center gap-3 rounded-3xl border border-border bg-card p-5">
            <Moon className="size-6 shrink-0 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Rest day. A walk is a bonus.</p>
          </div>
          {finishers.length > 0 ? <Checklist title="Optional" items={finishers} session={session} onToggle={toggleItem} onLog={saveLog} /> : null}
          {freeform()}
        </div>
      ) : day.kind === 'cardio' ? (
        <div className="space-y-3">
          {abs.length ? (
            <Checklist title="Core" items={abs} session={session} onToggle={toggleItem} onLog={saveLog} />
          ) : (
            <Checklist title="Pick one" items={finishers.map((f) => ({ ...f, optional: false }))} session={session} onToggle={toggleItem} onLog={saveLog} />
          )}
          {freeform()}
        </div>
      ) : !session ? (
        planPreview()
      ) : (
        <>
          {session.finished_at ? (
            <p className="flex items-center gap-2 rounded-2xl bg-primary/10 px-4 py-3 font-semibold text-primary">
              <Check className="size-5" /> Workout done{minutes > 0 && minutes < 300 ? ` · ${minutes} min` : ''}
              {kcal > 0 ? ` · ≈ ${kcal} kcal` : ''}
            </p>
          ) : null}
          {session.finished_at && sessionSets.length ? (
            <p className="rounded-2xl bg-secondary/60 px-4 py-3 text-sm text-muted-foreground">Have 30–40 g of protein in the next couple of hours to help your muscles recover.</p>
          ) : null}
          <div className="space-y-3">{cards.map(renderCard)}</div>
          {hiddenList()}

          {addButton()}

          {checkItems.length > 0 ? <Checklist title="Abs and cardio" items={checkItems} session={session} onToggle={toggleItem} onLog={saveLog} /> : null}

          {!session.finished_at ? (
            <button type="button" onClick={finish} className="h-14 w-full rounded-2xl bg-primary text-lg font-semibold text-primary-foreground active:opacity-90">
              Finish workout
            </button>
          ) : (
            <button type="button" onClick={() => update({ finished_at: null })} className="h-12 w-full rounded-2xl border border-border text-sm font-medium text-muted-foreground active:bg-accent">
              Reopen workout
            </button>
          )}
          <button
            type="button"
            onClick={() => (confirmDiscard ? discard() : setConfirmDiscard(true))}
            className={cn('flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-sm', confirmDiscard ? 'bg-destructive/15 text-destructive' : 'text-muted-foreground')}
          >
            <Trash2 className="size-4" /> {confirmDiscard ? 'Tap again to delete this workout' : 'Discard workout'}
          </button>
        </>
      )}

      <p className="rounded-2xl border border-border px-4 py-3 text-sm text-muted-foreground">
        <span className="font-semibold text-foreground">Tip: </span>{tipFor(today)}
      </p>
    </div>
  );

  function renderCard(slot: Slot) {
    return (
      <ExerciseCard
        key={`${session!.id}:${slot.id}`}
        session={session!}
        slot={slot}
        sets={sessionSets.filter((s) => s.program_exercise_id === slot.id)}
        open={activeSlot === slot.id}
        advice={advice.get(slot.id) ?? null}
        easy={easy}
        extra={slot.id.startsWith('extra-')}
        skipped={skippedIds.has(slot.id)}
        onSkip={(skip) => skipSlot(slot, skip)}
        onToggle={() => setOpenSlot(activeSlot === slot.id ? '' : slot.id)}
        onDone={() => {
          const after = cards.slice(cards.indexOf(slot) + 1).find((c) => !skippedIds.has(c.id));
          setOpenSlot(after ? after.id : '');
        }}
      />
    );
  }

  function addButton() {
    return adding ? (
      <ExercisePicker
        title={liftDay ? 'Add to this workout' : 'Log an exercise'}
        exclude={cards.map((c) => c.exercise_id)}
        onPick={addExercise}
        onPickCardio={(id) => { setChecks({ [id]: false }); setAdding(false); }}
        onClose={() => setAdding(false)}
      />
    ) : (
      <button type="button" onClick={() => setAdding(true)} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-border text-sm font-medium text-muted-foreground active:bg-accent">
        <Plus className="size-4" /> {liftDay ? 'Add exercise' : 'Log an exercise'}
      </button>
    );
  }

  /** Off-plan exercises on rest, run and core days: push-ups at home and so on. */
  function freeform() {
    return (
      <>
        {session && extraSlots.length ? <div className="space-y-3">{extraSlots.map(renderCard)}</div> : null}
        {addedCardio.length ? <Checklist title="Cardio" items={addedCardio} session={session} onToggle={toggleItem} onLog={saveLog} /> : null}
        {addButton()}
      </>
    );
  }

  function hiddenList() {
    if (!hidden.length) return null;
    return (
      <div className="space-y-1 rounded-2xl bg-secondary/40 px-4 py-3 text-sm text-muted-foreground">
        {hidden.map((sl) => (
          <p key={sl.id} className="flex items-center justify-between gap-3">
            <span>Hidden after {advice.get(sl.id)?.times} skips: {program.exercises[sl.exercise_id].name}</span>
            <button type="button" onClick={() => setShown(new Set([...shown, sl.id]))} className="shrink-0 font-medium text-primary">Add back</button>
          </p>
        ))}
      </div>
    );
  }

  function planPreview() {
    return (
      <div className="space-y-3">
        <section className="divide-y divide-border rounded-3xl border border-border bg-card">
          {visible.map((slot) => {
            const ex = program.exercises[slot.exercise_id];
            const p = prefillFor(data, slot, ex, undefined, easy);
            return (
              <div key={slot.id} className="flex items-center gap-3 px-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{ex.name}</p>
                  <p className="tabular text-sm text-muted-foreground">{slot.sets} × {slot.rep_min === slot.rep_max ? slot.rep_min : `${slot.rep_min}–${slot.rep_max}`}</p>
                </div>
                <p className="tabular text-right text-lg font-semibold">
                  {p.suggestion.weight_lb === 0 ? 'BW' : p.suggestion.weight_lb !== null ? fmt(p.suggestion.weight_lb) : '–'}
                  {p.suggestion.weight_lb ? <span className="ml-0.5 text-xs font-normal text-muted-foreground">lb</span> : null}
                </p>
              </div>
            );
          })}
        </section>
        {hiddenList()}
        <button type="button" onClick={start} className="h-14 w-full rounded-2xl bg-primary text-lg font-semibold text-primary-foreground active:opacity-90">
          Start workout
        </button>
      </div>
    );
  }
}

function WorkoutPicker({ ids, current, recommended, today, easy, onEasy, onPick }: { ids: number[]; current: number; recommended: number; today: string; easy: boolean; onEasy(v: boolean): void; onPick(id: number): void }) {
  const data = useData();
  const store = useStore();
  const [renaming, setRenaming] = useState<number | null>(null);
  const [name, setName] = useState('');

  const save = () => {
    const n = name.trim();
    if (renaming !== null && n) store.renameDay(renaming, n.slice(0, 60));
    setRenaming(null);
  };

  return (
    <section className="space-y-1 rounded-3xl border border-border bg-card p-2">
      <div className="flex items-center justify-between gap-3 px-3 py-2">
        <span className="text-sm">
          Hotel gym
          <span className="block text-xs text-muted-foreground">Dumbbell and bodyweight versions</span>
        </span>
        <Switch checked={data.settings.low_recovery_mode} onCheckedChange={(v) => store.updateSettings({ low_recovery_mode: v })} aria-label="Hotel gym" />
      </div>
      <div className="flex items-center justify-between gap-3 px-3 py-2">
        <span className="text-sm">
          Easy day
          <span className="block text-xs text-muted-foreground">Tired? One set fewer, no weight increases, no HIIT</span>
        </span>
        <Switch checked={easy} onCheckedChange={onEasy} aria-label="Easy day" />
      </div>
      {ids.map((id) => {
        const d = data.program.days.find((x) => x.weekday === id)!;
        const ago = daysSince(data, today, id);
        if (renaming === id) {
          return (
            <form key={id} onSubmit={(e) => { e.preventDefault(); save(); }} className="flex items-center gap-2 rounded-2xl bg-secondary/60 p-2">
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-label="Workout name"
                className="h-10 min-w-0 flex-1 rounded-xl bg-background px-3 text-base outline-none"
              />
              <button type="submit" className="h-10 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground">Save</button>
            </form>
          );
        }
        const when = ago === null ? (d.kind === 'lift' ? 'Not done yet' : '') : ago === 0 ? 'Done today' : ago === 1 ? 'Yesterday' : `${ago} days ago`;
        return (
          <div key={id} className={cn('flex items-center rounded-2xl', id === current && 'bg-secondary')}>
            <button type="button" onClick={() => onPick(id)} className="min-w-0 flex-1 px-3 py-2.5 text-left">
              <span className="block truncate font-medium">{d.name}</span>
              {id === recommended || when ? (
                <span className="block text-xs text-muted-foreground">
                  {id === recommended ? <span className="font-medium text-primary">Suggested{when ? ' · ' : ''}</span> : null}
                  {when}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => { setRenaming(id); setName(d.name); }}
              aria-label={`Rename ${d.name}`}
              className="grid size-10 shrink-0 place-items-center rounded-xl text-muted-foreground active:bg-accent"
            >
              <Pencil className="size-4" />
            </button>
          </div>
        );
      })}
    </section>
  );
}

const CARDIO_KIND: Record<string, CardioKind> = { 'cardio:run': 'run', 'cardio:treadmill': 'walk' };

function OtherActivity({ onSave, onPick, onClose }: { onSave(id: string, log: CardioLog): void; onPick(workoutId: number): void; onClose(): void }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const data = useData();
  const has = (id: number) => data.program.days.some((d) => d.weekday === id);
  const item = CARDIO_EXTRAS.find((c) => c.id === chosen);
  return (
    <section className="space-y-3 rounded-3xl border border-primary/30 bg-card p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{item ? item.title : 'Log something else'}</h2>
        <button type="button" onClick={onClose} className="h-9 rounded-xl px-3 text-sm text-muted-foreground active:bg-accent">Close</button>
      </div>
      {item ? (
        <CardioForm kind={CARDIO_KIND[item.id] ?? 'other'} initial={{ kind: CARDIO_KIND[item.id] ?? 'other', minutes: 30 }} onSave={(log) => onSave(item.id, log)} />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {CARDIO_EXTRAS.map((c) => (
            <button key={c.id} type="button" onClick={() => setChosen(c.id)} className="h-12 rounded-2xl border border-border px-3 text-left text-sm font-medium active:bg-accent">{c.title}</button>
          ))}
          {has(HOME_ID) ? <button type="button" onClick={() => onPick(HOME_ID)} className="h-12 rounded-2xl border border-border px-3 text-left text-sm font-medium active:bg-accent">Home workout</button> : null}
          {has(CORE_ID) ? <button type="button" onClick={() => onPick(CORE_ID)} className="h-12 rounded-2xl border border-border px-3 text-left text-sm font-medium active:bg-accent">Core at home</button> : null}
        </div>
      )}
    </section>
  );
}

type Item = {
  id: string;
  title: string;
  detail?: string;
  optional?: boolean;
  /** Cardio items can log minutes, incline and speed. */
  kind?: CardioKind;
  easy?: boolean;
  warn?: boolean;
  target?: Partial<CardioLog>;
};

function Checklist({ title, items, session, onToggle, onLog }: { title: string; items: Item[]; session?: SessionRecord; onToggle(id: string): void; onLog(it: Item, log: CardioLog): void }) {
  const [logging, setLogging] = useState<string | null>(null);
  const checked = session?.checklist ?? {};
  return (
    <section className="rounded-3xl border border-border bg-card p-2">
      <h2 className="px-3 pb-1 pt-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
      {items.map((it) => {
        const log = getLog(session, it.id);
        const warn = log ? offPlan(log) : null;
        return (
          <div key={it.id} className="rounded-2xl">
            <div className="flex items-start gap-3 p-3">
              <button type="button" onClick={() => onToggle(it.id)} aria-pressed={!!checked[it.id]} aria-label={`Done: ${it.title}`} className={cn('mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border', checked[it.id] ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40')}>
                {checked[it.id] ? <Check className="size-4" strokeWidth={3} /> : null}
              </button>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{it.title}{it.optional ? <span className="font-normal text-muted-foreground"> · optional</span> : null}</p>
                {it.detail ? <p className={cn('text-sm', it.warn ? 'text-amber-200' : 'text-muted-foreground')}>{it.detail}</p> : null}
                {log ? <p className="tabular mt-1 text-sm font-medium text-primary">You did: {summary(log)}</p> : null}
                {warn ? <p className="mt-1 text-sm text-amber-200">{warn}</p> : null}
              </div>
              {it.kind ? (
                <button
                  type="button"
                  onClick={() => setLogging(logging === it.id ? null : it.id)}
                  aria-expanded={logging === it.id}
                  className="flex h-9 shrink-0 items-center gap-1 rounded-xl border border-primary/40 bg-primary/10 px-3 text-sm font-semibold text-primary active:bg-primary/20"
                >
                  {log ? <Pencil className="size-3.5" /> : <Plus className="size-3.5" />} {log ? 'Edit' : 'Log'}
                </button>
              ) : null}
            </div>
            {logging === it.id && it.kind ? (
              <CardioForm
                kind={it.kind}
                initial={log ?? { kind: it.kind, minutes: parseInt(it.title.match(/(\d+)\s*min/)?.[1] ?? '', 10) || null, ...it.target }}
                onSave={(l) => { onLog(it, l); setLogging(null); }}
              />
            ) : null}
          </div>
        );
      })}
    </section>
  );
}

function CardioForm({ kind, initial, onSave }: { kind: CardioKind; initial: CardioLog; onSave(log: CardioLog): void }) {
  const [log, setLog] = useState<CardioLog>({ ...initial, kind });
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(log); }} className="mx-3 mb-3 space-y-3 rounded-2xl bg-secondary/40 p-3">
      <div className="grid grid-cols-3 gap-2">
        {FIELDS[kind].map((f) => (
          <label key={f.key} className="space-y-1">
            <input
              type="number"
              inputMode="decimal"
              step={f.step}
              min={0}
              value={log[f.key] ?? ''}
              placeholder="–"
              onChange={(e) => setLog({ ...log, [f.key]: e.target.value === '' ? null : Number(e.target.value) })}
              onFocus={(e) => e.target.select()}
              className="tabular h-12 w-full rounded-xl bg-background text-center text-lg font-semibold outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
            />
            <span className="block text-center text-xs text-muted-foreground">{f.label}</span>
          </label>
        ))}
      </div>
      {kind === 'walk' || kind === 'run' ? (
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Felt</span>
          {(['easy', 'right', 'hard'] as const).map((e) => (
            <button key={e} type="button" aria-pressed={log.feel === e} onClick={() => setLog({ ...log, feel: log.feel === e ? null : e })}
              className={cn('h-8 rounded-full border px-3 capitalize', log.feel === e ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-foreground')}>
              {e === 'right' ? 'About right' : e}
            </button>
          ))}
        </div>
      ) : null}
      <button type="submit" className="h-11 w-full rounded-xl bg-primary font-semibold text-primary-foreground">Save</button>
    </form>
  );
}
