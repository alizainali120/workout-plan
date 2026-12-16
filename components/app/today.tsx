'use client';
import { useState } from 'react';
import { Check, Flag, Moon, Sparkles, Trash2, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useData, useStore } from '@/lib/data/store';
import type { SessionRecord } from '@/lib/data/types';
import { WEEKDAY_NAMES, WEEKDAY_SHORT, addDays, isoWeekday, mondayOf, todayIn } from '@/lib/dates';
import { ABS_ALTERNATES } from '@/lib/program/data';
import { finishersFor, isLiftDay, newThisWeek, programWeek, slotsFor } from '@/lib/program/schedule';
import { cn } from '@/lib/utils';
import { fmt, prefillFor, sessionCounts } from '@/lib/workout';
import { ExerciseCard } from './exercise-card';

export function Today() {
  const data = useData();
  const store = useStore();
  const { settings, program } = data;
  const today = todayIn(settings.timezone);
  const week = programWeek(today, settings.program_start_date);
  const [weekday, setWeekday] = useState(() => {
    // Resume today's unfinished session even if it is another day's workout.
    const open = data.sessions.find((s) => s.date === today && !s.finished_at);
    return open?.program_day_id ?? isoWeekday(today);
  });
  const [openSlot, setOpenSlot] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const day = program.days.find((d) => d.weekday === weekday)!;
  const low = settings.low_recovery_mode;
  const liftDay = isLiftDay(program, weekday, low);
  const session = data.sessions
    .filter((s) => s.date === today && s.program_day_id === weekday)
    .sort((a, b) => b.started_at.localeCompare(a.started_at))[0];
  const sessionLow = session?.low_recovery ?? low;
  const slots = slotsFor(program, weekday, week, { delayed_swaps: settings.delayed_swaps, low_recovery_mode: sessionLow });
  const sessionSets = session ? data.sets.filter((s) => s.session_id === session.id) : [];
  const finishers = finishersFor(day, week, sessionLow, settings.delayed_swaps);
  const changes = newThisWeek(week, settings.delayed_swaps);
  const firstOpen = slots.find((sl) => sessionSets.filter((s) => s.program_exercise_id === sl.id).length < sl.sets)?.id ?? null;
  const activeSlot = openSlot === null ? firstOpen : openSlot;

  const start = () => {
    const now = new Date().toISOString();
    const s: SessionRecord = {
      id: crypto.randomUUID(), date: today, program_day_id: weekday, program_week: week || 1, started_at: now, finished_at: null,
      is_trainer_session: false, low_recovery: low, notes: '', checklist: {}, updated_at: now,
    };
    store.saveSession(s, []);
    setOpenSlot(null);
  };

  const update = (patch: Partial<SessionRecord>) => {
    if (session) store.saveSession({ ...session, ...patch }, sessionSets);
  };

  const toggleItem = (id: string) => {
    if (!session) {
      // Cardio and rest days: ticking the item records the day.
      const now = new Date().toISOString();
      store.saveSession({
        id: crypto.randomUUID(), date: today, program_day_id: weekday, program_week: week || 1, started_at: now, finished_at: now,
        is_trainer_session: false, low_recovery: low, notes: '', checklist: { [id]: true }, updated_at: now,
      }, []);
      return;
    }
    update({ checklist: { ...session.checklist, [id]: !session.checklist[id] } });
  };

  const missingTracked = slots.filter((sl) => program.exercises[sl.exercise_id].is_tracked && !sessionSets.some((s) => s.program_exercise_id === sl.id));

  const finish = () => {
    if (!session) return;
    if (missingTracked.length && !session.is_trainer_session) {
      toast.error(`Log your top set for ${program.exercises[missingTracked[0].exercise_id].name} first.`);
      setOpenSlot(missingTracked[0].id);
      return;
    }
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

  return (
    <div className="space-y-4">
      <header className="space-y-3">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-sm font-medium text-muted-foreground">
              {weekday === isoWeekday(today) ? 'Today' : WEEKDAY_NAMES[weekday]} · {week === 0 ? 'Starts ' + new Date(settings.program_start_date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : `Week ${week}`}
            </p>
            <h1 className="text-[28px] font-bold leading-tight tracking-tight">{liftDay || day.kind !== 'lift' ? day.name : 'Rest (low-recovery week)'}</h1>
          </div>
          {low ? <Badge variant="secondary">Low recovery</Badge> : null}
        </div>
        <DayPicker today={today} selected={weekday} onSelect={(d) => { setWeekday(d); setOpenSlot(null); }} />
      </header>

      {changes.length > 0 ? (
        <div className="space-y-2">
          {changes.map((c) => (
            <div key={c.key} className="rounded-3xl border border-primary/30 bg-primary/10 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-primary"><Sparkles className="size-4" /> New this week</p>
              <p className="mt-1 font-semibold">{c.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{c.cue}</p>
            </div>
          ))}
        </div>
      ) : null}

      {!liftDay ? (
        <RecoveryCard title={day.kind === 'lift' ? 'Low-recovery week: rest, or pick Mon, Tue or Thu.' : day.name} items={finishers} checked={session?.checklist ?? {}} onToggle={toggleItem} />
      ) : !session ? (
        planPreview()
      ) : (
        <>
          {session.finished_at ? <FinishedCard session={session} slots={slots} /> : null}
          <div className="space-y-3">
            {slots.map((slot) => (
              <ExerciseCard
                key={`${session.id}:${slot.id}`}
                session={session}
                slot={slot}
                sets={sessionSets.filter((s) => s.program_exercise_id === slot.id)}
                open={activeSlot === slot.id}
                locked={false}
                onToggle={() => setOpenSlot(activeSlot === slot.id ? '' : slot.id)}
                onDone={() => {
                  const next = slots[slots.indexOf(slot) + 1];
                  setOpenSlot(next ? next.id : '');
                }}
              />
            ))}
          </div>

          {day.abs_json.length > 0 ? (
            <Checklist title="Abs · 8–10 min" note={ABS_ALTERNATES[weekday]} items={day.abs_json.map((a) => ({ id: a.id, title: a.label }))} checked={session.checklist} onToggle={toggleItem} />
          ) : null}
          {finishers.length > 0 ? <Checklist title="Finisher" items={finishers} checked={session.checklist} onToggle={toggleItem} /> : null}

          <section className="space-y-3 rounded-3xl border border-border bg-card p-4">
            <label className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 font-medium"><UserRound className="size-4 text-muted-foreground" /> Trainer-led session</span>
              <Switch checked={session.is_trainer_session} onCheckedChange={(v) => update({ is_trainer_session: v })} aria-label="Trainer-led session" />
            </label>
            {session.is_trainer_session ? <p className="text-xs text-muted-foreground">Counts as today&apos;s session. Tracked lifts are optional.</p> : null}
            <Textarea
              placeholder="Notes (optional)"
              defaultValue={session.notes}
              onBlur={(e) => e.target.value !== session.notes && update({ notes: e.target.value })}
              className="min-h-20 rounded-2xl text-base"
            />
          </section>

          {!session.finished_at ? (
            <button type="button" onClick={finish} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-semibold text-primary-foreground active:opacity-90">
              <Flag className="size-5" /> Finish workout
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

  function planPreview() {
    const list = slots;
    const done = data.sessions.find((s) => s.date !== today && s.program_day_id === weekday && s.date >= mondayOf(today) && sessionCounts(s, data.sets));
    return (
      <div className="space-y-3">
        {done ? <p className="rounded-2xl bg-secondary/60 px-4 py-3 text-sm text-muted-foreground">Already done this week on {WEEKDAY_NAMES[isoWeekday(done.date)]}.</p> : null}
        <section className="divide-y divide-border rounded-3xl border border-border bg-card">
          {list.map((slot) => {
            const ex = program.exercises[slot.exercise_id];
            const p = prefillFor(data, slot, ex);
            return (
              <div key={slot.id} className="flex items-center gap-3 px-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate font-medium">{ex.name}{ex.is_tracked ? <span className="text-primary">★</span> : null}</p>
                  <p className="tabular text-sm text-muted-foreground">{slot.sets} × {slot.rep_min === slot.rep_max ? slot.rep_min : `${slot.rep_min}–${slot.rep_max}`}</p>
                </div>
                <p className="tabular text-right text-lg font-semibold">
                  {p.suggestion.weight_lb !== null ? fmt(p.suggestion.weight_lb) : '–'}
                  <span className="ml-0.5 text-xs font-normal text-muted-foreground">lb</span>
                </p>
              </div>
            );
          })}
        </section>
        <button type="button" onClick={start} className="h-14 w-full rounded-2xl bg-primary text-lg font-semibold text-primary-foreground shadow-[0_8px_30px_-10px] shadow-primary/50 active:opacity-90">
          Start workout
        </button>
        <p className="text-center text-xs text-muted-foreground">5 min warm-up · ~40 min lifting · abs · finisher. Stop each set with about 2 reps left.</p>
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
        const lift = isLiftDay(data.program, d, data.settings.low_recovery_mode);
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

function Checklist({ title, note, items, checked, onToggle }: { title: string; note?: string; items: Item[]; checked: Record<string, boolean>; onToggle(id: string): void }) {
  return (
    <section className="rounded-3xl border border-border bg-card p-2">
      <div className="px-3 pb-1 pt-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
        {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
      </div>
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

function RecoveryCard({ title, items, checked, onToggle }: { title: string; items: Item[]; checked: Record<string, boolean>; onToggle(id: string): void }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 rounded-3xl border border-border bg-card p-5">
        <div className="grid size-12 place-items-center rounded-2xl bg-secondary"><Moon className="size-6 text-muted-foreground" /></div>
        <div>
          <p className="font-semibold">{title}</p>
          <p className="text-sm text-muted-foreground">Recovery counts. Walk if you feel like it.</p>
        </div>
      </div>
      {items.length > 0 ? <Checklist title="Optional" items={items} checked={checked} onToggle={onToggle} /> : null}
    </div>
  );
}

function FinishedCard({ session, slots }: { session: SessionRecord; slots: ReturnType<typeof slotsFor> }) {
  const data = useData();
  const minutes = session.finished_at ? Math.round((Date.parse(session.finished_at) - Date.parse(session.started_at)) / 60000) : 0;
  const next = slots
    .map((slot) => {
      const performed = data.sets.find((s) => s.session_id === session.id && s.program_exercise_id === slot.id)?.performed_exercise_id ?? slot.exercise_id;
      const ex = data.program.exercises[performed];
      const p = prefillFor(data, slot, ex); // includes this session as "last"
      return { ex, p };
    })
    .filter((x) => x.p.suggestion.kind === 'increase' || x.p.suggestion.kind === 'decrease');
  return (
    <section className="rounded-3xl border border-primary/30 bg-primary/10 p-4">
      <p className="flex items-center gap-2 font-semibold text-primary"><Check className="size-5" /> Workout done{minutes > 0 && minutes < 300 ? ` · ${minutes} min` : ''}</p>
      {next.length ? (
        <ul className="mt-2 space-y-1 text-sm">
          {next.map(({ ex, p }) => (
            <li key={ex.id} className="tabular">
              <span className="text-muted-foreground">Next {ex.name}:</span> {fmt(p.suggestion.weight_lb)} lb × {p.suggestion.reps}
              {p.suggestion.kind === 'increase' ? ' ↑' : ' ↓'}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">Same weights next time. Add reps toward the top of each range.</p>
      )}
    </section>
  );
}
