'use client';
import { useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { useData, useStore } from '@/lib/data/store';
import { CARDIO_EXTRAS, SUGGESTED_EXTRAS } from '@/lib/program/data';
import type { Equipment, ExerciseDef } from '@/lib/program/types';
import { frequentExtras } from '@/lib/rotation';
import { cn } from '@/lib/utils';

const EQUIPMENT: { id: Equipment; label: string }[] = [
  { id: 'machine', label: 'Machine' },
  { id: 'cable', label: 'Cable' },
  { id: 'dumbbell', label: 'Dumbbell' },
  { id: 'barbell', label: 'Barbell' },
  { id: 'kettlebell', label: 'Kettlebell' },
  { id: 'bodyweight', label: 'Bodyweight' },
];

/** Keeps two exercises with the same name apart. */
function suffix() {
  return crypto.randomUUID().slice(0, 4);
}

type Props = {
  title: string;
  /** Exercises already in the workout. */
  exclude: string[];
  onPick(exerciseId: string): void;
  /** Offer cardio too (ticked in the checklist rather than logged in sets). */
  onPickCardio?(id: string): void;
  onClose(): void;
};

/** Pick any exercise: the ones you add often, a few suggestions, search, or a new one. */
export function ExercisePicker({ title, exclude, onPick, onPickCardio, onClose }: Props) {
  const data = useData();
  const store = useStore();
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const all = Object.values(data.program.exercises);
  const available = (id: string) => !!data.program.exercises[id] && !exclude.includes(id);

  const frequent = frequentExtras(data).filter(available).slice(0, 6);
  const suggested = SUGGESTED_EXTRAS.filter((id) => available(id) && !frequent.includes(id)).slice(0, 6);
  const q = query.trim().toLowerCase();
  const matches = q
    ? all
        .filter((e) => !exclude.includes(e.id) && q.split(/\s+/).every((w) => e.name.toLowerCase().includes(w)))
        .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)) || a.name.localeCompare(b.name))
        .slice(0, 12)
    : [];
  const cardio = onPickCardio ? CARDIO_EXTRAS.filter((c) => !q || c.title.toLowerCase().includes(q)) : [];
  const exact = all.some((e) => e.name.toLowerCase() === q);

  const create = (equipment: Equipment) => {
    const trimmed = query.trim().replace(/\s+/g, ' ');
    const name = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'exercise';
    const row: ExerciseDef = {
      id: `custom-${slug}-${suffix()}`,
      name,
      equipment,
      is_tracked: false,
      increment_lb: equipment === 'dumbbell' ? 2.5 : 5,
      form_cue: null,
      default_alt_ids: [],
      start_weight_lb: equipment === 'bodyweight' ? 0 : null,
      start_note: null,
    };
    store.addExercise(row);
    onPick(row.id);
  };

  return (
    <section className="space-y-3 rounded-3xl border border-primary/30 bg-card p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-full text-muted-foreground active:bg-accent">
          <X className="size-5" />
        </button>
      </div>
      <label className="flex h-12 items-center gap-2 rounded-2xl bg-secondary/70 px-3">
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <span className="sr-only">Search exercises</span>
        <input
          value={query}
          onChange={(e) => { setQuery(e.target.value); setCreating(false); }}
          placeholder="Search, e.g. dips or run"
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
      </label>

      {q ? (
        <Group title={matches.length || cardio.length ? 'Results' : 'No match'}>
          {matches.map((e) => <Option key={e.id} label={e.name} onClick={() => onPick(e.id)} />)}
          {cardio.map((c) => <Option key={c.id} label={c.title} hint="Cardio" onClick={() => onPickCardio!(c.id)} />)}
        </Group>
      ) : (
        <>
          {frequent.length ? (
            <Group title="You often add">{frequent.map((id) => <Option key={id} label={data.program.exercises[id].name} onClick={() => onPick(id)} />)}</Group>
          ) : null}
          {suggested.length ? (
            <Group title="Suggested">{suggested.map((id) => <Option key={id} label={data.program.exercises[id].name} onClick={() => onPick(id)} />)}</Group>
          ) : null}
          {cardio.length ? <Group title="Cardio">{cardio.map((c) => <Option key={c.id} label={c.title} onClick={() => onPickCardio!(c.id)} />)}</Group> : null}
        </>
      )}

      {q && !exact ? (
        creating ? (
          <div className="space-y-2 rounded-2xl bg-secondary/40 p-3">
            <p className="text-sm">What does <span className="font-semibold">{query.trim()}</span> use?</p>
            <div className="flex flex-wrap gap-2">
              {EQUIPMENT.map((eq) => (
                <button key={eq.id} type="button" onClick={() => create(eq.id)} className="h-10 rounded-xl border border-border px-3 text-sm active:bg-accent">
                  {eq.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setCreating(true)} className="flex h-12 w-full items-center gap-2 rounded-2xl px-3 text-sm font-medium text-primary active:bg-accent">
            <Plus className="size-4" /> Add “{query.trim()}” as a new exercise
          </button>
        )
      ) : null}
    </section>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <h3 className="px-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">{title}</h3>
      <div className="grid gap-1.5">{children}</div>
    </div>
  );
}

function Option({ label, hint, onClick }: { label: string; hint?: string; onClick(): void }) {
  return (
    <button type="button" onClick={onClick} className={cn('flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-border px-4 py-2 text-left text-sm active:bg-accent')}>
      <span>{label}</span>
      {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
    </button>
  );
}
