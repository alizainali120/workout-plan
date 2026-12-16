'use client';
import { useState } from 'react';
import { CalendarClock, ChevronRight, Plane, Ruler, ScanLine } from 'lucide-react';
import { useData } from '@/lib/data/store';
import { WEEKDAY_SHORT, addDays, daysBetween, formatShortDate, isoWeekday, localDateOf, mondayOf, todayIn } from '@/lib/dates';
import { dailyWeights, nextInBodyDue, rollingAverage } from '@/lib/metrics';
import { TRACKED_LIFTS } from '@/lib/program/data';
import { programWeek } from '@/lib/program/schedule';
import { cn } from '@/lib/utils';
import { fmt, latestTopSet, weekProgress } from '@/lib/workout';
import type { Tab } from './app-shell';
import { InBodyForm, MondayCheckForm } from './body-forms';

export function Home({ go }: { go(t: Tab): void }) {
  const data = useData();
  const { settings } = data;
  const tz = settings.timezone;
  const today = todayIn(tz);
  const week = programWeek(today, settings.program_start_date);
  const progress = weekProgress(data, today);
  const daysToTrip = daysBetween(today, settings.trip_start);
  const [showInBody, setShowInBody] = useState(false);

  const weights = rollingAverage(dailyWeights(data.measurements, tz));
  const lastWeight = weights.at(-1);
  const waist = data.measurements.filter((m) => m.waist_in !== null).sort((a, b) => b.measured_at.localeCompare(a.measured_at))[0];
  const inbody = data.measurements.filter((m) => m.source === 'inbody').sort((a, b) => b.measured_at.localeCompare(a.measured_at))[0];
  const inbodyDate = inbody ? localDateOf(inbody.measured_at, tz) : null;
  const due = nextInBodyDue(settings.inbody_first_due, inbodyDate);
  const inbodySoon = daysBetween(today, due) <= 3;

  const isMonday = isoWeekday(today) === 1;
  const mondayDone = data.measurements.some((m) => m.source === 'manual' && localDateOf(m.measured_at, tz) === today);
  const todayLift = progress.liftDays.includes(isoWeekday(today));

  return (
    <div className="space-y-4">
      <header className="pt-1">
        <p className="text-sm font-medium text-muted-foreground">
          {new Date(today + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
        </p>
        <h1 className="text-[28px] font-bold tracking-tight">{week === 0 ? 'Program starts soon' : `Week ${week}`}</h1>
      </header>

      {/* Countdown + week */}
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-3xl border border-border bg-gradient-to-br from-primary/20 to-card p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground"><Plane className="size-3.5" /> Trip</p>
          <p className="tabular mt-2 text-5xl font-bold tracking-tighter">{daysToTrip > 0 ? daysToTrip : 0}</p>
          <p className="text-sm text-muted-foreground">{daysToTrip > 0 ? 'days to ' : ''}{formatShortDate(settings.trip_start)}–{new Date(settings.trip_end + 'T12:00:00').getDate()}</p>
        </div>
        <button type="button" onClick={() => go('today')} className="rounded-3xl border border-border bg-card p-4 text-left active:bg-accent">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">This week</p>
          <p className="tabular mt-2 text-5xl font-bold tracking-tighter">{progress.done}<span className="text-2xl text-muted-foreground">/{progress.planned}</span></p>
          <div className="mt-2 flex gap-1">
            {progress.liftDays.map((d) => (
              <span key={d} className={cn('h-1.5 flex-1 rounded-full', progress.doneWeekdays.has(d) ? 'bg-primary' : 'bg-secondary')} title={WEEKDAY_SHORT[d]} />
            ))}
          </div>
        </button>
      </section>

      {todayLift ? (
        <button type="button" onClick={() => go('today')} className="flex w-full items-center justify-between rounded-3xl bg-primary px-5 py-4 text-left font-semibold text-primary-foreground active:opacity-90">
          <span>
            <span className="block text-xs font-medium uppercase tracking-wider opacity-70">Today</span>
            {data.program.days.find((d) => d.weekday === isoWeekday(today))?.name}
          </span>
          <ChevronRight className="size-6" />
        </button>
      ) : null}

      {isMonday && !mondayDone ? (
        <section className="rounded-3xl border border-primary/30 bg-card p-4">
          <p className="mb-3 flex items-center gap-2 font-semibold"><Ruler className="size-4 text-primary" /> Monday check</p>
          <MondayCheckForm />
        </section>
      ) : null}

      {inbodySoon ? (
        <section className="rounded-3xl border border-amber-300/30 bg-card p-4">
          <p className="flex items-center gap-2 font-semibold"><CalendarClock className="size-4 text-amber-300" /> InBody scan {daysBetween(today, due) < 0 ? 'overdue' : 'due'} {formatShortDate(due)}</p>
          <p className="mt-1 text-sm text-muted-foreground">Same time of day, before eating, no workout beforehand.</p>
          {showInBody ? <div className="mt-3"><InBodyForm onSaved={() => setShowInBody(false)} /></div> : (
            <button type="button" onClick={() => setShowInBody(true)} className="mt-3 h-11 rounded-xl bg-secondary px-4 text-sm font-medium">Enter scan</button>
          )}
        </section>
      ) : null}

      {/* Body */}
      <section className="grid grid-cols-2 gap-3">
        <Stat label="Weight · 7-day avg" value={lastWeight ? fmt(lastWeight.avg) : '–'} unit="lb" sub={lastWeight ? `Scale · ${formatShortDate(lastWeight.date)}` : 'Import or log a weigh-in'} onClick={() => go('progress')} />
        <Stat label="Waist" value={waist ? fmt(waist.waist_in, 2) : '–'} unit="in" sub={waist ? formatShortDate(localDateOf(waist.measured_at, tz)) : 'Monday check'} onClick={() => go('progress')} />
        <button type="button" onClick={() => go('progress')} className="col-span-2 rounded-3xl border border-border bg-card p-4 text-left active:bg-accent">
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground"><ScanLine className="size-3.5" /> InBody{inbodyDate ? ` · ${formatShortDate(inbodyDate)}` : ''}</p>
          {inbody ? (
            <div className="mt-2 grid grid-cols-2">
              <p className="tabular text-3xl font-bold tracking-tight">{fmt(inbody.body_fat_pct)}<span className="text-base font-medium text-muted-foreground">% fat</span></p>
              <p className="tabular text-3xl font-bold tracking-tight">{fmt(inbody.skeletal_muscle_lb)}<span className="text-base font-medium text-muted-foreground"> lb SMM</span></p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">No scans yet. Next due {formatShortDate(due)}.</p>
          )}
        </button>
      </section>

      {/* Tracked lifts */}
      <section className="rounded-3xl border border-border bg-card p-4">
        <p className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">Tracked lifts · top set</p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          {TRACKED_LIFTS.map((t) => {
            const top = latestTopSet(data, t.exerciseIds);
            return (
              <div key={t.key}>
                <p className="truncate text-sm text-muted-foreground">{t.label}</p>
                <p className="tabular text-2xl font-bold tracking-tight">
                  {top ? <>{fmt(top.weight_lb)}<span className="text-base font-medium text-muted-foreground"> × {top.reps}</span></> : '–'}
                </p>
              </div>
            );
          })}
        </div>
      </section>
      <p className="pb-2 text-center text-xs text-muted-foreground">Week of {formatShortDate(mondayOf(today))}–{formatShortDate(addDays(mondayOf(today), 6))}</p>
    </div>
  );
}

function Stat({ label, value, unit, sub, onClick }: { label: string; value: string; unit: string; sub: string; onClick(): void }) {
  return (
    <button type="button" onClick={onClick} className="rounded-3xl border border-border bg-card p-4 text-left active:bg-accent">
      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="tabular mt-2 text-3xl font-bold tracking-tight">{value}<span className="text-base font-medium text-muted-foreground"> {unit}</span></p>
      <p className="truncate text-xs text-muted-foreground">{sub}</p>
    </button>
  );
}
