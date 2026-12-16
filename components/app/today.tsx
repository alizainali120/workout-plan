'use client';
import { useState } from 'react';
import { Check, Moon, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useData, useStore } from '@/lib/data/store';
import type { SessionRecord } from '@/lib/data/types';
import { WEEKDAY_NAMES, WEEKDAY_SHORT, addDays, isoWeekday, localDateOf, mondayOf, todayIn } from '@/lib/dates';
import { TRAVEL_ABS } from '@/lib/program/data';
import { finishersFor, isLiftDay, newThisWeek, programWeek, slotsFor } from '@/lib/program/schedule';
import { cn } from '@/lib/utils';
import { fmt, prefillFor, sessionCounts, trainingStart, weekProgress } from '@/lib/workout';
import { insights, slotAdvice, slotOutcomes, type SlotAdvice } from '@/lib/coach';
import { MondayCheckForm } from './body-forms';
import { ExerciseCard } from './exercise-card';

export function Today() {
  const data = useData();
  const store = useStore();
  const { settings, program } = data;
  const tz = settings.timezone;
  const today = todayIn(tz);
  const week = programWeek(today, trainingStart(data, today));
  const [weekday, setWeekday] = useState(() => {
    // Resume today's unfinished session even if it is another day's workout.
    const open = data.sessions.find((s) => s.date === today && !s.finished_at);
    return open?.program_day_id ?? isoWeekday(today);
  });
  const [openSlot, setOpenSlot] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const day = program.days.find((d) => d.weekday === weekday)!;
  const low = settings.low_recovery_mode;
  const liftDay = isLiftDay(program, weekday);
  const session = data.sessions
    .filter((s) => s.date === today && s.program_day_id === weekday)
    .sort((a, b) => b.started_at.localeCompare(a.started_at))[0];
  const sessionLow = session?.low_recovery ?? low;
  const slots = slotsFor(program, weekday, week, { delayed_swaps: settings.delayed_swaps, low_recovery_mode: sessionLow });
  const sessionSets = session ? data.sets.filter((s) => s.session_id === session.id) : [];
  const finishers = finishersFor(day, week, sessionLow, settings.delayed_swaps);
  const abs = day.abs_json.map((a) => ({ id: a.id, title: (sessionLow && TRAVEL_ABS[weekday]?.[a.id]) || a.label }));
  const extras: Item[] = [...abs, ...finishers];
  const changes = newThisWeek(week, settings.delayed_swaps);
  // Advice from past sessions; none in travel mode, where the exercises differ.
  const advice = new Map<string, SlotAdvice | null>(
    slots.map((sl) => [sl.id, sessionLow ? null : slotAdvice(slotOutcomes(data, sl, session?.id), program.exercises[sl.exercise_id].is_tracked)]),
  );
  const [shown, setShown] = useState<Set<string>>(new Set());
  const isHidden = (sl: (typeof slots)[number]) =>
    advice.get(sl.id)?.kind === 'hidden' && !shown.has(sl.id) && !sessionSets.some((s) => s.program_exercise_id === sl.id);
  const visible = slots.filter((sl) => !isHidden(sl));
  const hidden = slots.filter(isHidden);
  const tips = insights(data, today);
  const firstOpen = visible.find((sl) => sessionSets.filter((s) => s.program_exercise_id === sl.id).length < sl.sets)?.id ?? null;
  const activeSlot = openSlot === null ? firstOpen : openSlot;

  const progress = weekProgress(data, today);
  const showMondayCheck =
    isoWeekday(today) === 1 && !data.measurements.some((m) => m.source === 'manual' && localDateOf(m.measured_at, tz) === today);

  const newSession = (patch: Partial<SessionRecord> = {}): SessionRecord => {
    const now = new Date().toISOString();
    return {
      id: crypto.randomUUID(), date: today, program_day_id: weekday, program_week: week || 1, started_at: now, finished_at: null,
      is_trainer_session: false, low_recovery: low, notes: '', checklist: {}, updated_at: now, ...patch,
    };
  };

  const start = () => {
    store.saveSession(newSession(), []);
    setOpenSlot(null);
  };

  const update = (patch: Partial<SessionRecord>) => {
    if (session) store.saveSession({ ...session, ...patch }, sessionSets);
  };

  const toggleItem = (id: string) => {
    // On cardio and rest days, ticking an item records the day.
    if (!session) return store.saveSession(newSession({ finished_at: new Date().toISOString(), checklist: { [id]: true } }), []);
    update({ checklist: { ...session.checklist, [id]: !session.checklist[id] } });
  };

  const finish = () => {
    if (!session) return;
    update({ finished_at: new Date().toISOString() });
    for (const sl of slots) localStorage.removeItem(`draft:${session.id}:${sl.id}`);
    toast.success('Workout saved');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const discard = () => {
    if (!session) return;
    store.deleteSession(session.id);
    setConfirmDiscard(false);
  };

  const minutes = session?.finished_at ? Math.round((Date.parse(session.finished_at) - Date.parse(session.started_at)) / 60000) : 0;

  return (
    <div className="space-y-4">
      <header className="space-y-3 pt-1">
        <p className="tabular text-sm font-medium text-muted-foreground">
          {`Week ${week}`} · {progress.done}/{progress.planned} this week
          {low ? <span className="text-primary"> · Travel mode</span> : null}
        </p>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">
          {weekday === isoWeekday(today) ? '' : `${WEEKDAY_NAMES[weekday]} · `}{day.name}
        </h1>
        <DayPicker today={today} selected={weekday} onSelect={(d) => { setWeekday(d); setOpenSlot(null); }} />
      </header>

      {showMondayCheck && weekday === isoWeekday(today) ? (
        <section className="rounded-3xl border border-primary/30 bg-card p-4">
          <p className="mb-3 font-semibold">Monday weigh-in</p>
          <MondayCheckForm />
        </section>
      ) : null}

      {tips.map((t) => (
        <p key={t.text} className={cn('rounded-2xl px-4 py-3 text-sm', t.tone === 'good' ? 'bg-primary/10 text-primary' : 'bg-amber-300/10 text-amber-200')}>{t.text}</p>
      ))}

      {changes.map((c) => (
        <p key={c.key} className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">
          <span className="font-semibold text-primary">New this week:</span> {c.title}
        </p>
      ))}

      {!liftDay ? (
        <div className="space-y-3">
          <div className="flex items-center gap-3 rounded-3xl border border-border bg-card p-5">
            <Moon className="size-6 shrink-0 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Recovery day. A walk is a bonus.</p>
          </div>
          {finishers.length > 0 ? <Checklist title="Optional" items={finishers} checked={session?.checklist ?? {}} onToggle={toggleItem} /> : null}
        </div>
      ) : !session ? (
        planPreview()
      ) : (
        <>
          {session.finished_at ? (
            <p className="flex items-center gap-2 rounded-2xl bg-primary/10 px-4 py-3 font-semibold text-primary">
              <Check className="size-5" /> Workout done{minutes > 0 && minutes < 300 ? ` · ${minutes} min` : ''}
            </p>
          ) : null}
          <div className="space-y-3">
            {visible.map((slot) => (
              <ExerciseCard
                key={`${session.id}:${slot.id}`}
                session={session}
                slot={slot}
                sets={sessionSets.filter((s) => s.program_exercise_id === slot.id)}
                open={activeSlot === slot.id}
                advice={advice.get(slot.id) ?? null}
                onToggle={() => setOpenSlot(activeSlot === slot.id ? '' : slot.id)}
                onDone={() => {
                  const next = visible[visible.indexOf(slot) + 1];
                  setOpenSlot(next ? next.id : '');
                }}
              />
            ))}
          </div>
          {hiddenList()}

          {extras.length > 0 ? <Checklist title="Abs and cardio" items={extras} checked={session.checklist} onToggle={toggleItem} /> : null}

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
    </div>
  );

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
    const done = data.sessions.find((s) => s.date !== today && s.program_day_id === weekday && s.date >= mondayOf(today) && sessionCounts(s, data.sets));
    return (
      <div className="space-y-3">
        {done ? <p className="rounded-2xl bg-secondary/60 px-4 py-3 text-sm text-muted-foreground">Already done this week on {WEEKDAY_NAMES[isoWeekday(done.date)]}.</p> : null}
        <section className="divide-y divide-border rounded-3xl border border-border bg-card">
          {visible.map((slot) => {
            const ex = program.exercises[slot.exercise_id];
            const p = prefillFor(data, slot, ex);
            return (
              <div key={slot.id} className="flex items-center gap-3 px-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{ex.name}</p>
                  <p className="tabular text-sm text-muted-foreground">{slot.sets} × {slot.rep_min === slot.rep_max ? slot.rep_min : `${slot.rep_min}–${slot.rep_max}`}</p>
                </div>
                <p className="tabular text-right text-lg font-semibold">
                  {p.suggestion.weight_lb === 0 ? 'BW' : p.suggestion.weight_lb !== null ? fmt(p.suggestion.weight_lb) : '–'}
                  {p.suggestion.weight_lb !== 0 ? <span className="ml-0.5 text-xs font-normal text-muted-foreground">lb</span> : null}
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

function DayPicker({ today, selected, onSelect }: { today: string; selected: number; onSelect(d: number): void }) {
  const data = useData();
  const monday = mondayOf(today);
  return (
    <div className="grid grid-cols-7 gap-1.5" role="tablist" aria-label="Day">
      {[1, 2, 3, 4, 5, 6, 7].map((d) => {
        const date = addDays(monday, d - 1);
        const lift = isLiftDay(data.program, d);
        const done = data.sessions.some((s) => s.program_day_id === d && s.date >= monday && s.date <= addDays(monday, 6) && sessionCounts(s, data.sets));
        return (
          <button
            key={d}
            type="button"
            role="tab"
            aria-selected={selected === d}
            onClick={() => onSelect(d)}
            className={cn(
              'flex h-14 flex-col items-center justify-center rounded-2xl text-xs font-medium',
              selected === d ? 'bg-foreground text-background' : 'bg-secondary/60 text-muted-foreground',
              date === today && selected !== d && 'ring-1 ring-primary/60',
            )}
          >
            <span>{WEEKDAY_SHORT[d]}</span>
            <span className={cn('mt-1 size-1.5 rounded-full', done ? 'bg-primary' : lift ? 'bg-muted-foreground/40' : 'bg-transparent')} />
          </button>
        );
      })}
    </div>
  );
}

type Item = { id: string; title: string; detail?: string; optional?: boolean };

function Checklist({ title, items, checked, onToggle }: { title: string; items: Item[]; checked: Record<string, boolean>; onToggle(id: string): void }) {
  return (
    <section className="rounded-3xl border border-border bg-card p-2">
      <h2 className="px-3 pb-1 pt-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
      {items.map((it) => (
        <button key={it.id} type="button" onClick={() => onToggle(it.id)} aria-pressed={!!checked[it.id]} className="flex w-full items-start gap-3 rounded-2xl p-3 text-left active:bg-accent">
          <span className={cn('mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border', checked[it.id] ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40')}>
            {checked[it.id] ? <Check className="size-4" strokeWidth={3} /> : null}
          </span>
          <span className="min-w-0">
            <span className="block font-medium">{it.title}{it.optional ? <span className="font-normal text-muted-foreground"> · optional</span> : null}</span>
            {it.detail ? <span className="block text-sm text-muted-foreground">{it.detail}</span> : null}
          </span>
        </button>
      ))}
    </section>
  );
}
