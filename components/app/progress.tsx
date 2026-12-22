'use client';
import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, ComposedChart, Tooltip, XAxis, YAxis, Bar, BarChart } from 'recharts';
import { useData, useStore } from '@/lib/data/store';
import { addDays, formatShortDate, localDateOf, todayIn } from '@/lib/dates';
import { dailyWeights, rollingAverage, type Measurement } from '@/lib/metrics';
import { TRACKED_LIFTS } from '@/lib/program/data';
import { cn } from '@/lib/utils';
import { fmt, topSetSeries } from '@/lib/workout';
import { dayKcal } from '@/lib/energy';
import { ActivityRings } from './activity-rings';

const axis = { stroke: 'var(--muted-foreground)', fontSize: 11, tickLine: false, axisLine: false } as const;
const tooltipStyle = {
  contentStyle: { background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 12 },
  labelStyle: { color: 'var(--muted-foreground)' },
};
const tickDate = (d: string) => formatShortDate(d);

export function Progress() {
  const data = useData();
  const tz = data.settings.timezone;
  const today = todayIn(tz);
  // Weight shows the last 90 days; waist and lifts show everything.
  const from = addDays(today, -90);

  const weights = rollingAverage(dailyWeights(data.measurements, tz)).filter((p) => p.date >= from);
  const waist = data.measurements
    .filter((m) => m.waist_in !== null)
    .map((m) => ({ date: localDateOf(m.measured_at, tz), waist: Number(m.waist_in) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const activity = [...data.activity].filter((a) => a.date >= addDays(today, -14)).sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="space-y-4">
      <h1 className="pt-1 text-[28px] font-bold tracking-tight">Progress</h1>
      <ActivityRings />
      <Card title="Body weight" subtitle="Last 90 days · line is the 7-day average">
        {weights.length ? (
          <ResponsiveContainer width="100%" height={200}>
            <ComposedChart data={weights} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="date" tickFormatter={tickDate} {...axis} minTickGap={32} />
              <YAxis domain={['dataMin - 1', 'dataMax + 1']} {...axis} tickFormatter={(v) => fmt(v, 0)} width={44} />
              <Tooltip {...tooltipStyle} labelFormatter={(d) => formatShortDate(String(d))} formatter={(v, n) => [`${fmt(Number(v))} lb`, n === 'avg' ? '7-day avg' : 'Weigh-in']} />
              {/* Daily weigh-ins as dots only; a Scatter here adds a blank tooltip row. */}
              <Line dataKey="weight" stroke="none" dot={{ r: 2.5, fill: 'var(--muted-foreground)', stroke: 'none', fillOpacity: 0.6 }} activeDot={false} isAnimationActive={false} />
              <Line dataKey="avg" stroke="var(--chart-1)" strokeWidth={2.5} dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        ) : <Empty text="Log a weigh-in, or import your scale CSV in Settings." />}
      </Card>

      <Card title="Waist" subtitle="Inches at the navel">
        {waist.length ? (
          <ResponsiveContainer width="100%" height={160}>
            <LineChart data={waist} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="date" tickFormatter={tickDate} {...axis} minTickGap={32} />
              <YAxis domain={['dataMin - 0.5', 'dataMax + 0.5']} {...axis} tickFormatter={(v) => fmt(v, 1)} width={44} />
              <Tooltip {...tooltipStyle} labelFormatter={(d) => formatShortDate(String(d))} formatter={(v) => [`${fmt(Number(v), 2)} in`, 'Waist']} />
              <Line dataKey="waist" stroke="var(--chart-2)" strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        ) : <Empty text="The Workout screen asks for your waist every week." />}
      </Card>

      <Card title="Main lifts" subtitle="Heaviest set each session">
        {TRACKED_LIFTS.some((t) => topSetSeries(data, t.exerciseIds).length) ? (
          <div className="grid grid-cols-2 gap-2">
            {TRACKED_LIFTS.map((t) => (
              <MiniLine key={t.key} title={t.label} data={topSetSeries(data, t.exerciseIds)} dataKey="weight" color="var(--chart-1)" unit=" lb" />
            ))}
          </div>
        ) : <Empty text="Bench, squat, lat pulldown and RDL show up here once you log them." />}
      </Card>

      {activity.length ? (
        <Card title="Steps" subtitle="Apple Health · last 14 days">
          <StepsBars data={activity} today={today} />
        </Card>
      ) : null}

      <EnergyCard activity={activity} today={today} />

      <RecentEntries rows={data.measurements} />
    </div>
  );
}

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-border bg-card p-4">
      <h2 className="font-semibold">{title}</h2>
      {subtitle ? <p className="mb-3 text-xs text-muted-foreground">{subtitle}</p> : <div className="mb-3" />}
      {children}
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="grid h-24 place-items-center rounded-2xl bg-secondary/40 px-4 text-center text-sm text-muted-foreground">{text}</p>;
}

function MiniLine<T extends { date: string }>({ title, data, dataKey, color, unit }: { title: string; data: T[]; dataKey: keyof T & string; color: string; unit: string }) {
  const last = data.at(-1);
  return (
    <div className="rounded-2xl bg-secondary/40 p-3">
      <p className="truncate text-xs text-muted-foreground">{title}</p>
      <p className="tabular text-xl font-bold">{last ? `${fmt(Number(last[dataKey]))}${unit}` : '–'}</p>
      {data.length > 1 ? (
        <ResponsiveContainer width="100%" height={56}>
          <LineChart data={data} margin={{ top: 4, right: 2, left: 2, bottom: 0 }}>
            <YAxis hide domain={['dataMin', 'dataMax']} />
            <Tooltip {...tooltipStyle} labelFormatter={(_, p) => formatShortDate(String(p?.[0]?.payload?.date ?? ''))} formatter={(v) => [`${fmt(Number(v))}${unit}`, title]} />
            <Line dataKey={dataKey} stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      ) : data.length ? <p className="h-14 pt-2 text-xs text-muted-foreground">One session so far</p> : <p className="pt-1 text-xs text-muted-foreground">Not logged yet</p>}
    </div>
  );
}

function StepsBars({ data, today }: { data: { date: string; steps: number | null }[]; today: string }) {
  // Today is still in progress, so it is drawn but left out of the average.
  const done = data.filter((d) => d.date < today && (d.steps ?? 0) > 0);
  const avg = done.length ? done.reduce((a, b) => a + (b.steps ?? 0), 0) / done.length : null;
  const todaySteps = data.find((d) => d.date === today)?.steps ?? null;
  // One slot per day, so a single day of data is a single thin bar.
  const days = Array.from({ length: 14 }, (_, i) => {
    const date = addDays(today, i - 13);
    return { date, steps: data.find((d) => d.date === date)?.steps ?? null };
  });
  return (
    <div>
      {avg !== null ? (
        <p className="tabular text-2xl font-bold">{Math.round(avg).toLocaleString()}<span className="text-sm font-medium text-muted-foreground"> a day</span></p>
      ) : (
        <p className="tabular text-2xl font-bold">{(todaySteps ?? 0).toLocaleString()}<span className="text-sm font-medium text-muted-foreground"> so far today</span></p>
      )}
      {avg !== null && todaySteps !== null ? <p className="tabular text-xs text-muted-foreground">Today so far: {todaySteps.toLocaleString()}</p> : null}
      <ResponsiveContainer width="100%" height={64}>
        <BarChart data={days} margin={{ top: 6, right: 0, left: 0, bottom: 0 }}>
          <YAxis hide domain={[0, (max: number) => Math.max(max, 10000)]} />
          <Bar dataKey="steps" fill="var(--chart-2)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Calories burned: Apple Health's Active Energy when synced, plus the app's estimate for logged workouts. */
function EnergyCard({ activity, today }: { activity: { date: string; active_kcal?: number | null }[]; today: string }) {
  const data = useData();
  const past = activity.filter((a) => a.date < today && (a.active_kcal ?? 0) > 0);
  const avg = past.length ? Math.round(past.reduce((s, a) => s + (a.active_kcal ?? 0), 0) / past.length) : null;
  const todayKcal = activity.find((a) => a.date === today)?.active_kcal ?? null;
  const week = Array.from({ length: 7 }, (_, i) => dayKcal(data, addDays(today, -i))).reduce((a, b) => a + b, 0);
  if (avg === null && todayKcal === null && week === 0) return null;
  return (
    <Card title="Calories burned" subtitle="Estimates, for motivation rather than accounting">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-secondary/40 p-3">
          <p className="text-xs text-muted-foreground">Active, per day</p>
          <p className="tabular text-xl font-bold">{avg === null ? '–' : avg.toLocaleString()}<span className="text-sm font-medium text-muted-foreground"> kcal</span></p>
          <p className="text-xs text-muted-foreground">
            {avg !== null ? 'Apple Health, 14 days' : todayKcal !== null ? `${todayKcal.toLocaleString()} so far today; the average starts tomorrow` : 'Add Active Energy to the Shortcut'}
          </p>
        </div>
        <div className="rounded-2xl bg-secondary/40 p-3">
          <p className="text-xs text-muted-foreground">Workouts, last 7 days</p>
          <p className="tabular text-xl font-bold">≈ {week.toLocaleString()}<span className="text-sm font-medium text-muted-foreground"> kcal</span></p>
          <p className="text-xs text-muted-foreground">From what you logged</p>
        </div>
      </div>
    </Card>
  );
}

function RecentEntries({ rows }: { rows: Measurement[] }) {
  const store = useStore();
  const data = useData();
  const [confirm, setConfirm] = useState<string | null>(null);
  const recent = rows
    .filter((m) => m.source === 'manual')
    .sort((a, b) => b.measured_at.localeCompare(a.measured_at))
    .slice(0, 4);
  if (!recent.length) return null;
  return (
    <Card title="Recent waist entries" subtitle="Tap the bin twice to delete">
      <ul className="divide-y divide-border">
        {recent.map((m) => (
          <li key={m.id} className="flex items-center gap-3 py-2.5 text-sm">
            <span className="w-14 shrink-0 text-muted-foreground">{formatShortDate(localDateOf(m.measured_at, data.settings.timezone))}</span>
            <span className="tabular min-w-0 flex-1 truncate">
              {[m.waist_in !== null ? `${fmt(m.waist_in, 2)} in` : null, m.weight_lb !== null ? `${fmt(m.weight_lb)} lb` : null].filter(Boolean).join(' · ')}
            </span>
            <button type="button" aria-label="Delete entry" onClick={() => (confirm === m.id ? store.deleteMeasurement(m.id!) : setConfirm(m.id!))}
              className={cn('grid size-10 place-items-center rounded-xl', confirm === m.id ? 'bg-destructive/20 text-destructive' : 'text-muted-foreground')}>
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
