'use client';
import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Scatter, ComposedChart, Tooltip, XAxis, YAxis, Bar, BarChart } from 'recharts';
import { useData, useStore } from '@/lib/data/store';
import { addDays, formatShortDate, localDateOf, todayIn } from '@/lib/dates';
import { dailyWeights, rollingAverage, type Measurement } from '@/lib/metrics';
import { TRACKED_LIFTS } from '@/lib/program/data';
import { cn } from '@/lib/utils';
import { fmt, topSetSeries } from '@/lib/workout';
import { InBodyForm, MondayCheckForm } from './body-forms';

const RANGES = [
  { id: '30', label: '30D', days: 30 },
  { id: '90', label: '90D', days: 90 },
  { id: 'all', label: 'All', days: 10_000 },
] as const;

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
  const [range, setRange] = useState<(typeof RANGES)[number]['id']>('90');
  const [form, setForm] = useState<'monday' | 'inbody' | null>(null);
  const from = addDays(today, -RANGES.find((r) => r.id === range)!.days);

  const weights = rollingAverage(dailyWeights(data.measurements, tz)).filter((p) => p.date >= from);
  const waist = data.measurements
    .filter((m) => m.waist_in !== null)
    .map((m) => ({ date: localDateOf(m.measured_at, tz), waist: Number(m.waist_in) }))
    .filter((p) => p.date >= from)
    .sort((a, b) => a.date.localeCompare(b.date));
  const inbody = data.measurements
    .filter((m) => m.source === 'inbody')
    .map((m) => ({ date: localDateOf(m.measured_at, tz), bf: m.body_fat_pct, smm: m.skeletal_muscle_lb }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const activity = [...data.activity].filter((a) => a.date >= addDays(today, -14)).sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="space-y-4">
      <header className="flex items-end justify-between pt-1">
        <h1 className="text-[28px] font-bold tracking-tight">Progress</h1>
        <div className="flex rounded-xl bg-secondary p-1" role="radiogroup" aria-label="Range">
          {RANGES.map((r) => (
            <button key={r.id} type="button" role="radio" aria-checked={range === r.id} onClick={() => setRange(r.id)}
              className={cn('h-8 rounded-lg px-3 text-xs font-semibold', range === r.id ? 'bg-background text-foreground' : 'text-muted-foreground')}>
              {r.label}
            </button>
          ))}
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => setForm(form === 'monday' ? null : 'monday')} className={cn('h-12 rounded-2xl border text-sm font-medium', form === 'monday' ? 'border-primary text-primary' : 'border-border')}>+ Monday check</button>
        <button type="button" onClick={() => setForm(form === 'inbody' ? null : 'inbody')} className={cn('h-12 rounded-2xl border text-sm font-medium', form === 'inbody' ? 'border-primary text-primary' : 'border-border')}>+ InBody scan</button>
      </div>
      {form ? (
        <Card title={form === 'monday' ? 'Monday check' : 'InBody scan'}>
          {form === 'monday' ? <MondayCheckForm onSaved={() => setForm(null)} /> : <InBodyForm onSaved={() => setForm(null)} />}
        </Card>
      ) : null}

      <Card title="Body weight" subtitle="Home scale and Monday checks · line = 7-day average">
        {weights.length ? (
          <ResponsiveContainer width="100%" height={200}>
            <ComposedChart data={weights} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="date" tickFormatter={tickDate} {...axis} minTickGap={32} />
              <YAxis domain={['dataMin - 1', 'dataMax + 1']} {...axis} tickFormatter={(v) => fmt(v, 0)} width={44} />
              <Tooltip {...tooltipStyle} labelFormatter={(d) => formatShortDate(String(d))} formatter={(v, n) => [`${fmt(Number(v))} lb`, n === 'avg' ? '7-day avg' : 'Daily']} />
              <Scatter dataKey="weight" fill="var(--muted-foreground)" opacity={0.5} r={2} isAnimationActive={false} />
              <Line dataKey="avg" stroke="var(--chart-1)" strokeWidth={2.5} dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        ) : <Empty text="Import your scale CSV in Settings, or log a Monday check." />}
      </Card>

      <Card title="Waist" subtitle="At the navel, Monday checks">
        {waist.length ? (
          <ResponsiveContainer width="100%" height={160}>
            <LineChart data={waist} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="date" tickFormatter={tickDate} {...axis} minTickGap={32} />
              <YAxis domain={['dataMin - 0.5', 'dataMax + 0.5']} {...axis} tickFormatter={(v) => fmt(v, 1)} width={44} />
              <Tooltip {...tooltipStyle} labelFormatter={(d) => formatShortDate(String(d))} formatter={(v) => [`${fmt(Number(v), 2)} in`, 'Waist']} />
              <Line dataKey="waist" stroke="var(--chart-2)" strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        ) : <Empty text="Log your waist on Monday mornings." />}
      </Card>

      <Card title="InBody" subtitle="Reference device · not comparable with the home scale">
        {inbody.length ? (
          <div className="grid grid-cols-2 gap-2">
            <MiniLine title="Body fat %" data={inbody} dataKey="bf" color="var(--chart-3)" unit="%" />
            <MiniLine title="Skeletal muscle" data={inbody} dataKey="smm" color="var(--chart-1)" unit=" lb" />
          </div>
        ) : <Empty text="Add a scan after your next InBody." />}
      </Card>

      <Card title="Tracked lifts" subtitle="Top set per session, total lb">
        <div className="grid grid-cols-2 gap-2">
          {TRACKED_LIFTS.map((t) => (
            <MiniLine key={t.key} title={t.label} data={topSetSeries(data, t.exerciseIds).filter((p) => p.date >= from)} dataKey="weight" color="var(--chart-1)" unit=" lb" />
          ))}
        </div>
      </Card>

      {activity.length ? (
        <Card title="Steps and sleep" subtitle="From Apple Health · last 14 days">
          <div className="grid grid-cols-2 gap-2">
            <MiniBars title="Steps" data={activity} dataKey="steps" />
            <MiniBars title="Sleep (h)" data={activity} dataKey="sleep_hours" />
          </div>
        </Card>
      ) : null}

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
      ) : <div className="h-14" />}
    </div>
  );
}

function MiniBars<T extends { date: string }>({ title, data, dataKey }: { title: string; data: T[]; dataKey: keyof T & string }) {
  const values = data.map((d) => Number(d[dataKey])).filter((v) => Number.isFinite(v) && v > 0);
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  return (
    <div className="rounded-2xl bg-secondary/40 p-3">
      <p className="text-xs text-muted-foreground">{title} · avg</p>
      <p className="tabular text-xl font-bold">{avg === null ? '–' : dataKey === 'steps' ? Math.round(avg).toLocaleString() : fmt(avg)}</p>
      <ResponsiveContainer width="100%" height={56}>
        <BarChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
          <Bar dataKey={dataKey as string} fill="var(--chart-2)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function RecentEntries({ rows }: { rows: Measurement[] }) {
  const store = useStore();
  const data = useData();
  const [confirm, setConfirm] = useState<string | null>(null);
  const recent = rows
    .filter((m) => m.source !== 'scale')
    .sort((a, b) => b.measured_at.localeCompare(a.measured_at))
    .slice(0, 8);
  if (!recent.length) return null;
  return (
    <Card title="Your entries" subtitle="Monday checks and InBody scans">
      <ul className="divide-y divide-border">
        {recent.map((m) => (
          <li key={m.id} className="flex items-center gap-3 py-2.5 text-sm">
            <span className="w-14 shrink-0 text-muted-foreground">{formatShortDate(localDateOf(m.measured_at, data.settings.timezone))}</span>
            <span className="tabular min-w-0 flex-1 truncate">
              {m.source === 'inbody'
                ? `InBody ${fmt(m.body_fat_pct)}% · ${fmt(m.skeletal_muscle_lb)} lb SMM`
                : [m.waist_in !== null ? `${fmt(m.waist_in, 2)} in` : null, m.weight_lb !== null ? `${fmt(m.weight_lb)} lb` : null].filter(Boolean).join(' · ')}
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
