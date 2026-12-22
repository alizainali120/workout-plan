'use client';
import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { GOALS, fractions, monthDates, ringsFor, summarize, weekDates, type DayRings } from '@/lib/activity';
import { useData } from '@/lib/data/store';
import { formatShortDate, isoWeekday, todayIn } from '@/lib/dates';
import { cn } from '@/lib/utils';

/**
 * Ring colors, outer to inner. Checked with the dataviz palette validator on the
 * dark card surface (lightness band, chroma, colorblind and normal-vision
 * separation, contrast all pass). Each ring is also named in the legend.
 */
const RINGS = [
  { key: 'workout', label: 'Workout', color: '#7cae20' },
  { key: 'steps', label: `${GOALS.steps.toLocaleString()} steps`, color: '#009aca' },
  { key: 'protein', label: `${GOALS.protein_g} g protein`, color: '#d78707' },
] as const;

type Range = 'week' | 'month';

export function ActivityRings() {
  const data = useData();
  const today = todayIn(data.settings.timezone);
  const [range, setRange] = useState<Range>('week');
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);

  const dates = range === 'week' ? weekDates(today, offset) : monthDates(today, offset);
  const days = ringsFor(data, dates, today);
  const sum = summarize(days);
  const detail = days.find((d) => d.date === (picked ?? today)) ?? null;

  const title = range === 'week'
    ? offset === 0 ? 'This week' : offset === 1 ? 'Last week' : `Week of ${formatShortDate(dates[0])}`
    : new Date(`${dates[0]}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const switchRange = (r: Range) => { setRange(r); setOffset(0); setPicked(null); };
  const move = (by: number) => { setOffset((o) => Math.max(0, o + by)); setPicked(null); };

  return (
    <section className="space-y-4 rounded-3xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex rounded-xl bg-secondary p-0.5 text-sm font-medium" role="tablist" aria-label="Range">
          {(['week', 'month'] as const).map((r) => (
            <button key={r} type="button" role="tab" aria-selected={range === r} onClick={() => switchRange(r)}
              className={cn('h-8 rounded-[10px] px-3 capitalize', range === r ? 'bg-background text-foreground' : 'text-muted-foreground')}>
              {r}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => move(1)} aria-label={`Previous ${range}`} className="grid size-9 place-items-center rounded-xl text-muted-foreground active:bg-accent"><ChevronLeft className="size-5" /></button>
          <span className="min-w-[7.5rem] text-center text-sm font-semibold">{title}</span>
          <button type="button" onClick={() => move(-1)} disabled={offset === 0} aria-label={`Next ${range}`} className="grid size-9 place-items-center rounded-xl text-muted-foreground active:bg-accent disabled:opacity-30"><ChevronRight className="size-5" /></button>
        </div>
      </div>

      {range === 'week' ? (
        <div className="grid grid-cols-7 gap-1">
          {days.map((d) => (
            <DayCell key={d.date} day={d} size={40} label={'MTWTFSS'[isoWeekday(d.date) - 1]} today={d.date === today} picked={d.date === detail?.date} onPick={setPicked} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-7 gap-1">
          {'MTWTFSS'.split('').map((l, i) => <span key={i} className="text-center text-[11px] font-medium text-muted-foreground">{l}</span>)}
          {Array.from({ length: isoWeekday(dates[0]) - 1 }, (_, i) => <span key={`pad-${i}`} />)}
          {days.map((d) => (
            <DayCell key={d.date} day={d} size={32} label={String(Number(d.date.slice(8)))} today={d.date === today} picked={d.date === detail?.date} onPick={setPicked} />
          ))}
        </div>
      )}

      {detail && !detail.future ? <DayDetail day={detail} /> : null}

      <dl className="space-y-2">
        <Stat color={RINGS[0].color} label="Worked out" value={`${sum.workouts} of ${sum.days} days`}
          note={range === 'week' ? `goal ${GOALS.workoutsPerWeek} a week` : `${(sum.workouts / Math.max(1, sum.days / 7)).toFixed(1)} a week`} />
        <Stat color={RINGS[1].color} label={`${GOALS.steps.toLocaleString()}+ steps`} value={`${sum.stepsGoal} of ${sum.days} days`} />
        <Stat color={RINGS[2].color} label={`${GOALS.protein_g} g+ protein`} value={`${sum.proteinGoal} of ${sum.days} days`} />
        <div className="flex items-center justify-between border-t border-border pt-2 text-sm">
          <dt className="text-muted-foreground">All three on the same day</dt>
          <dd className="tabular font-semibold">{sum.allThree} {sum.allThree === 1 ? 'day' : 'days'}</dd>
        </div>
      </dl>
    </section>
  );
}

function DayCell({ day, size, label, today, picked, onPick }: { day: DayRings; size: number; label: string; today: boolean; picked: boolean; onPick(date: string): void }) {
  return (
    <button
      type="button"
      disabled={day.future}
      onClick={() => onPick(day.date)}
      aria-label={formatShortDate(day.date)}
      aria-pressed={picked}
      className={cn('flex flex-col items-center gap-1 rounded-xl py-1 disabled:opacity-35', picked && 'bg-secondary')}
    >
      <Rings day={day} size={size} />
      <span className={cn('text-[11px] tabular', today ? 'font-bold text-foreground' : 'text-muted-foreground')}>{label}</span>
    </button>
  );
}

/** Three concentric rings, outer to inner, each filled to its share of the goal. */
function Rings({ day, size }: { day: DayRings; size: number }) {
  const f = fractions(day);
  const stroke = size >= 40 ? 4.5 : 3.5;
  const gap = 1.5;
  const values = [f.workout, f.steps, f.protein];
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      {RINGS.map((ring, i) => {
        const r = size / 2 - stroke / 2 - i * (stroke + gap);
        const c = 2 * Math.PI * r;
        const v = day.future ? 0 : values[i];
        return (
          <g key={ring.key} transform={`rotate(-90 ${size / 2} ${size / 2})`}>
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={ring.color} strokeOpacity={0.22} strokeWidth={stroke} />
            {v > 0 ? (
              <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={ring.color} strokeWidth={stroke} strokeLinecap="round"
                strokeDasharray={`${Math.max(v * c, 0.01)} ${c}`} />
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

function DayDetail({ day }: { day: DayRings }) {
  return (
    <p className="rounded-2xl bg-secondary/60 px-3 py-2 text-sm">
      <span className="font-semibold">{formatShortDate(day.date)}:</span>{' '}
      <span className="text-muted-foreground">
        {day.workout ? 'worked out' : 'no workout'}
        {' · '}{day.steps === null ? 'no steps synced' : `${day.steps.toLocaleString()} steps`}
        {' · '}{day.protein_g === null ? 'no food logged' : `${day.protein_g} g protein`}
      </span>
    </p>
  );
}

function Stat({ color, label, value, note }: { color: string; label: string; value: string; note?: string }) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <dt className="flex items-center gap-2">
        <span className="size-2.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
        {label}
      </dt>
      <dd className="tabular text-right font-semibold">
        {value}{note ? <span className="ml-1.5 font-normal text-muted-foreground">· {note}</span> : null}
      </dd>
    </div>
  );
}
