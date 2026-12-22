'use client';
import { useCallback, useMemo, useState } from 'react';
import { Barcode, ChevronLeft, ChevronRight, ClipboardPaste, Loader2, Pencil, Plus, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { useData, useStore } from '@/lib/data/store';
import type { Food, FoodLog } from '@/lib/data/types';
import { lookupBarcode, sameBarcode } from '@/lib/barcode';
import { addDays, todayIn, zonedWallTimeToISO } from '@/lib/dates';
import { logFrom, parseLabel, relog, STARTERS, TARGETS, totals, usual, weekAverage } from '@/lib/food';
import { checkFood, reference } from '@/lib/food-check';
import { localHour } from '@/lib/food-nudge';
import { cn } from '@/lib/utils';
import { BarcodeScanner } from './barcode-scanner';
import { Stepper } from './stepper';

const r = (n: number) => Math.round(n);
const macroLine = (f: { kcal: number; protein_g: number }) => `${r(f.kcal)} kcal · ${r(f.protein_g)} g protein`;

type Draft = Omit<Food, 'id' | 'archived' | 'updated_at'> & { id?: string };
const EMPTY: Draft = { name: '', serving: '1 serving', kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, estimate: false };

export function FoodScreen() {
  const data = useData();
  const store = useStore();
  const today = todayIn(data.settings.timezone);
  const [date, setDate] = useState(today);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Food | null>(null);
  const [servings, setServings] = useState(1);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [confirmDelete, setConfirmDelete] = useState('');
  const [openLog, setOpenLog] = useState('');
  const [logServings, setLogServings] = useState(1);
  const [scanning, setScanning] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);

  const foods = data.foods.filter((f) => !f.archived);
  const dayLogs = data.foodLogs.filter((l) => l.date === date).sort((a, b) => a.logged_at.localeCompare(b.logged_at));
  const t = totals(dayLogs);
  const hour = new Date().getHours();
  const usualFoods = useMemo(() => usual(data.foods, data.foodLogs, today, hour), [data.foods, data.foodLogs, today, hour]);
  const avg = weekAverage(data.foodLogs, today);

  const q = query.trim().toLowerCase();
  const matches = q ? foods.filter((f) => f.name.toLowerCase().includes(q)) : [];
  const starters = STARTERS.filter((s) => !foods.some((f) => f.name.toLowerCase() === s.name.toLowerCase()) && (!q || s.name.toLowerCase().includes(q)));

  const log = (food: Food, n = 1) => {
    const row = logFrom(food, n, date);
    store.logFood(row);
    setPicked(null);
    setQuery('');
    toast.success(`${food.name}${n !== 1 ? ` × ${n}` : ''} logged`, { action: { label: 'Undo', onClick: () => store.deleteFoodLog(row.id) } });
  };

  // A scan finds the food in your own list first, then asks Open Food Facts.
  const onCode = useCallback(async (code: string) => {
    setScanning(false);
    const own = data.foods.find((f) => !f.archived && sameBarcode(f.barcode, code));
    if (own) {
      setQuery(own.name);
      setPicked(own);
      setServings(1);
      return void toast.success(`${own.name}: pick servings and log.`);
    }
    setLookingUp(true);
    try {
      const found = await lookupBarcode(code);
      if (found) {
        setEditing({ ...EMPTY, ...found, estimate: false });
        toast.success('Found it. Check the numbers against the label, then save.');
      } else {
        setEditing({ ...EMPTY, barcode: code });
        toast('Not in Open Food Facts yet. Fill it in once from the label; the next scan finds it.');
      }
    } catch {
      toast.error('Could not reach Open Food Facts. Check your connection, or add the food by hand.');
    } finally {
      setLookingUp(false);
    }
  }, [data.foods]);

  const save = (d: Draft, thenLog: boolean) => {
    if (!d.name.trim()) return void toast.error('Give it a name.');
    if (!(d.kcal >= 0) || d.kcal >= 10000) return void toast.error('Check the calories.');
    const row: Food = { ...d, name: d.name.trim(), serving: d.serving.trim() || '1 serving', id: d.id ?? crypto.randomUUID(), archived: false, updated_at: new Date().toISOString() };
    store.saveFood(row);
    setEditing(null);
    if (thenLog) return log(row);
    // A correction applies to this day's entries of the food; earlier days keep theirs.
    const fixed = d.id ? dayLogs.filter((l) => l.food_id === d.id) : [];
    for (const l of fixed) store.logFood(relog(l, l.servings, row));
    toast.success(fixed.length ? `Saved, and updated ${fixed.length === 1 ? 'the entry' : `${fixed.length} entries`} on this day.` : 'Saved. Past days keep their old numbers.');
  };

  const toggleLog = (l: FoodLog) => {
    setConfirmDelete('');
    if (openLog === l.id) return setOpenLog('');
    setOpenLog(l.id);
    setLogServings(l.servings);
  };

  const saveServings = (l: FoodLog) => {
    if (logServings !== l.servings) {
      store.logFood(relog(l, logServings));
      toast.success(`${l.name} changed to ${logServings} serving${logServings === 1 ? '' : 's'}`, { action: { label: 'Undo', onClick: () => store.logFood(l) } });
    }
    setOpenLog('');
  };

  const remove = (l: FoodLog) => {
    if (confirmDelete !== l.id) return setConfirmDelete(l.id);
    store.deleteFoodLog(l.id);
    setConfirmDelete('');
  };

  if (editing) return <FoodForm initial={editing} onCancel={() => setEditing(null)} onSave={save} onArchive={editing.id ? () => {
    const f = data.foods.find((x) => x.id === editing.id);
    if (f) store.saveFood({ ...f, archived: true, updated_at: new Date().toISOString() });
    setEditing(null);
  } : undefined} />;

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Food</h1>
        <div className="flex items-center gap-1 text-sm">
          <button type="button" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))} className="grid size-9 place-items-center rounded-full text-muted-foreground"><ChevronLeft className="size-5" /></button>
          <span className="min-w-20 text-center font-medium">{date === today ? 'Today' : date === addDays(today, -1) ? 'Yesterday' : date.slice(5)}</span>
          <button type="button" aria-label="Next day" disabled={date >= today} onClick={() => setDate(addDays(date, 1))} className="grid size-9 place-items-center rounded-full text-muted-foreground disabled:opacity-30"><ChevronRight className="size-5" /></button>
        </div>
      </header>

      <section className="space-y-3 rounded-3xl border border-border bg-card p-4">
        <Bar label="Calories" value={t.kcal} target={TARGETS.kcal} unit="" />
        <Bar label="Protein" value={t.protein_g} target={TARGETS.protein_g} unit=" g" strong />
        <div className="grid grid-cols-2 gap-3">
          <Bar label="Carbs" value={t.carbs_g} target={TARGETS.carbs_g} unit=" g" small />
          <Bar label="Fat" value={t.fat_g} target={TARGETS.fat_g} unit=" g" small />
        </div>
        {dayLogs.length > 0 && t.protein_g < TARGETS.protein_g ? (
          <p className="text-sm text-muted-foreground">{r(TARGETS.protein_g - t.protein_g)} g protein to go{t.kcal < TARGETS.kcal ? ` in about ${r(TARGETS.kcal - t.kcal).toLocaleString()} kcal` : ''}.</p>
        ) : null}
      </section>

      <CatchUp date={date} today={today} logs={dayLogs} />

      {usualFoods.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">Your usual · tap to log one</h2>
          <div className="flex flex-wrap gap-2">
            {usualFoods.map((f) => (
              <button key={f.id} type="button" onClick={() => log(f)} className="rounded-full border border-border bg-card px-3 py-2 text-sm">
                {f.name} <span className="text-muted-foreground">· {r(f.kcal)}</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-muted-foreground">{date === today ? 'Eaten today' : 'Eaten'}</h2>
        {dayLogs.length === 0 ? (
          <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">Nothing logged yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
            {dayLogs.map((l) => {
              const food = l.food_id ? data.foods.find((f) => f.id === l.food_id) : undefined;
              const open = openLog === l.id;
              return (
                <li key={l.id}>
                  <div className="flex items-center gap-2 px-3 py-2.5">
                    <button type="button" onClick={() => toggleLog(l)} aria-expanded={open} className="min-w-0 flex-1 text-left">
                      <p className="truncate text-sm font-medium">{l.name}{l.servings !== 1 ? ` × ${l.servings}` : ''}</p>
                      <p className="text-xs text-muted-foreground">{macroLine(l)}</p>
                    </button>
                    <button type="button" onClick={() => remove(l)} aria-label={`Remove ${l.name}`}
                      className={cn('h-8 shrink-0 rounded-full px-2 text-xs', confirmDelete === l.id ? 'bg-destructive/20 px-3 text-destructive' : 'text-muted-foreground')}>
                      {confirmDelete === l.id ? 'Remove' : <X className="size-4" />}
                    </button>
                  </div>
                  {open ? (
                    <div className="space-y-2 border-t border-border p-3">
                      <div className="flex items-center gap-3">
                        <Stepper value={logServings} step={0.5} min={0.5} max={20} onChange={(v) => setLogServings(v && v > 0 ? v : 0.5)} label="Servings" />
                        <button type="button" onClick={() => saveServings(l)} className="h-11 flex-1 rounded-xl bg-primary font-semibold text-primary-foreground">
                          Save · {r((l.kcal / l.servings) * logServings)} kcal
                        </button>
                      </div>
                      {food ? (
                        <button type="button" onClick={() => { setOpenLog(''); setEditing(food); }} className="flex h-10 w-full items-center justify-center gap-2 rounded-xl text-sm text-muted-foreground">
                          <Pencil className="size-4" /> Wrong numbers? Edit {food.name}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <div className="flex gap-2">
          <label className="flex h-12 flex-1 items-center gap-2 rounded-2xl border border-border bg-card px-3">
            <Search className="size-4 text-muted-foreground" />
            <input value={query} onChange={(e) => { setQuery(e.target.value); setPicked(null); }} placeholder="Search your foods" className="h-full flex-1 bg-transparent outline-none" />
          </label>
          <button type="button" onClick={() => setScanning(true)} disabled={lookingUp} aria-label="Scan a barcode" className="grid h-12 w-12 place-items-center rounded-2xl border border-border bg-card text-primary disabled:opacity-50">
            {lookingUp ? <Loader2 className="size-5 animate-spin" /> : <Barcode className="size-5" />}
          </button>
          <button type="button" onClick={() => setEditing({ ...EMPTY, name: query.trim() })} className="flex h-12 items-center gap-1 rounded-2xl bg-primary px-4 font-semibold text-primary-foreground">
            <Plus className="size-4" /> New
          </button>
        </div>
        {scanning ? <BarcodeScanner onCode={onCode} onClose={() => setScanning(false)} /> : null}

        {!q && foods.length > 0 ? <h2 className="px-1 pt-1 text-sm font-semibold text-muted-foreground">Your foods · tap to pick servings</h2> : null}
        {(q ? matches : foods).map((f) => (
          <div key={f.id} className="rounded-2xl border border-border bg-card">
            <div className="flex items-center gap-2 p-3">
              <button type="button" onClick={() => { setPicked(picked?.id === f.id ? null : f); setServings(1); }} className="min-w-0 flex-1 text-left">
                <p className="truncate font-medium">{f.name}{f.estimate ? <span className="ml-2 rounded bg-amber-300/15 px-1.5 py-0.5 text-[11px] text-amber-200">estimate</span> : null}</p>
                <p className="text-xs text-muted-foreground">{f.serving} · {macroLine(f)}</p>
              </button>
              <button type="button" aria-label={`Edit ${f.name}`} onClick={() => setEditing(f)} className="grid size-9 place-items-center text-muted-foreground"><Pencil className="size-4" /></button>
            </div>
            {picked?.id === f.id ? (
              <div className="flex items-center gap-3 border-t border-border p-3">
                <Stepper value={servings} step={0.5} min={0.5} max={20} onChange={(v) => setServings(v && v > 0 ? v : 0.5)} label="Servings" />
                <button type="button" onClick={() => log(f, servings)} className="h-11 flex-1 rounded-xl bg-primary font-semibold text-primary-foreground">
                  Log {r(f.kcal * servings)} kcal
                </button>
              </div>
            ) : null}
          </div>
        ))}
        {q && matches.length === 0 && starters.length === 0 ? (
          <p className="px-1 text-sm text-muted-foreground">Not in your list yet. Tap New to add it.</p>
        ) : null}

        {starters.length > 0 && (q || foods.length < 4) ? (
          <div className="space-y-2 pt-2">
            <h2 className="text-sm font-semibold text-muted-foreground">Starting points · check the numbers, then save</h2>
            {starters.map((s) => (
              <button key={s.name} type="button" onClick={() => setEditing({ ...s })} className="flex w-full items-center justify-between rounded-2xl border border-dashed border-border p-3 text-left">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{s.name}</span>
                  <span className="block text-xs text-muted-foreground">{s.serving} · {macroLine(s)}</span>
                </span>
                <Plus className="size-4 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        ) : null}
      </section>

      {avg ? (
        <p className="rounded-2xl bg-secondary/50 px-4 py-3 text-sm text-muted-foreground">
          Last {avg.days} logged days: about {r(avg.kcal).toLocaleString()} kcal and {r(avg.protein_g)} g protein a day.
        </p>
      ) : null}
    </div>
  );
}

const MEALS = [
  { label: 'Breakfast', hour: 8 },
  { label: 'Lunch', hour: 13 },
  { label: 'Snack', hour: 16 },
  { label: 'Dinner', hour: 19 },
] as const;

/**
 * Evening catch-up: when a day looks thin (fewer than 3 entries or under
 * 1,200 kcal), list the meals with nothing logged near them and your usual
 * foods for that time. A tap logs it at that meal's time, so "your usual"
 * keeps learning what you eat when.
 */
function CatchUp({ date, today, logs }: { date: string; today: string; logs: FoodLog[] }) {
  const data = useData();
  const store = useStore();
  const tz = data.settings.timezone;
  const doneKey = `food-catchup-done:${date}`;
  const [dismissed, setDismissed] = useState(() => typeof window !== 'undefined' && localStorage.getItem(doneKey) === '1');
  const [shownFor, setShownFor] = useState(date);
  if (shownFor !== date) {
    setShownFor(date);
    setDismissed(typeof window !== 'undefined' && localStorage.getItem(doneKey) === '1');
  }

  const nowHour = localHour(new Date().toISOString(), tz);
  const kcal = logs.reduce((sum, l) => sum + l.kcal, 0);
  const due = date < today || nowHour >= 18;
  if (dismissed || !due || (logs.length >= 3 && kcal >= 1200)) return null;

  const loggedHours = logs.map((l) => localHour(l.logged_at, tz));
  const open = MEALS.filter((m) => (date < today || m.hour <= nowHour) && !loggedHours.some((h) => Math.abs(h - m.hour) <= 2));
  if (!open.length) return null;

  const add = (food: Food, hour: number, meal: string) => {
    const at = new Date(zonedWallTimeToISO(`${date}T${String(hour).padStart(2, '0')}:00:00`, tz));
    const row = logFrom(food, 1, date, at);
    store.logFood(row);
    toast.success(`${food.name} added to ${meal.toLowerCase()}`, { action: { label: 'Undo', onClick: () => store.deleteFoodLog(row.id) } });
  };
  const finish = () => {
    localStorage.setItem(doneKey, '1');
    setDismissed(true);
  };

  return (
    <section className="space-y-3 rounded-3xl border border-primary/30 bg-card p-4">
      <div>
        <h2 className="font-semibold">{date === today ? 'Missed anything today?' : 'Missed anything that day?'}</h2>
        <p className="text-sm text-muted-foreground">Tap what you had. Search below for anything else.</p>
      </div>
      {open.map((m) => {
        const options = usual(data.foods, data.foodLogs, today, m.hour, 4);
        return (
          <div key={m.label} className="space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{m.label}</h3>
            {options.length ? (
              <div className="flex flex-wrap gap-2">
                {options.map((f) => (
                  <button key={f.id} type="button" onClick={() => add(f, m.hour, m.label)} className="rounded-full border border-border bg-background px-3 py-2 text-sm">
                    {f.name} <span className="text-muted-foreground">· {r(f.kcal)}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Nothing usual yet for this time. Use search below.</p>
            )}
          </div>
        );
      })}
      <button type="button" onClick={finish} className="h-10 w-full rounded-xl bg-secondary text-sm font-medium">That is everything</button>
    </section>
  );
}

function Bar({ label, value, target, unit, strong, small }: { label: string; value: number; target: number; unit: string; strong?: boolean; small?: boolean }) {
  const pct = Math.min(100, (value / target) * 100);
  const over = value > target * 1.05;
  return (
    <div className="space-y-1">
      <div className={cn('flex items-baseline justify-between', small ? 'text-xs' : 'text-sm')}>
        <span className={cn(strong ? 'font-semibold' : 'text-muted-foreground')}>{label}</span>
        <span className="tabular"><span className="font-semibold">{r(value).toLocaleString()}</span><span className="text-muted-foreground"> / {target.toLocaleString()}{unit}</span></span>
      </div>
      <div className={cn('overflow-hidden rounded-full bg-secondary', small ? 'h-1.5' : 'h-2.5')}>
        <div className={cn('h-full rounded-full', over ? 'bg-amber-300' : 'bg-primary')} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function FoodForm({ initial, onSave, onCancel, onArchive }: { initial: Draft; onSave(d: Draft, thenLog: boolean): void; onCancel(): void; onArchive?: () => void }) {
  const [d, setD] = useState<Draft>(initial);
  const [paste, setPaste] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  // Warnings shown for exactly these numbers; editing anything hides them.
  const [warned, setWarned] = useState<{ key: string; thenLog: boolean; issues: string[] } | null>(null);
  const key = JSON.stringify(d);
  const issues = warned?.key === key ? warned.issues : [];
  const ref = reference(d.name);

  const trySave = (thenLog: boolean) => {
    const found = checkFood(d);
    if (found.length && warned?.key !== key) return setWarned({ key, thenLog, issues: found });
    onSave(d, thenLog);
  };
  const useTypical = () => {
    if (!ref) return;
    setD({ ...d, serving: ref.serving, kcal: ref.kcal, protein_g: ref.protein_g, carbs_g: ref.carbs_g, fat_g: ref.fat_g, estimate: true });
    setWarned(null);
  };

  const applyPaste = (text: string) => {
    const got = parseLabel(text);
    if (Object.keys(got).length === 0) return void toast.error('Could not find calories or macros in that text.');
    setD({ ...d, ...got, estimate: false });
    setShowPaste(false);
    toast.success('Filled from the label. Check the numbers.');
  };

  const num = (key: 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g', label: string) => (
    <label className="space-y-1">
      <span className="block text-xs text-muted-foreground">{label}</span>
      <input type="number" inputMode="decimal" min={0} step="any" value={d[key] || ''} placeholder="0"
        onChange={(e) => setD({ ...d, [key]: e.target.value === '' ? 0 : Number(e.target.value) })}
        className="tabular h-12 w-full rounded-xl bg-background px-3 text-lg font-semibold outline-none" />
    </label>
  );

  return (
    <form onSubmit={(e) => { e.preventDefault(); trySave(!initial.id); }} className="space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">{initial.id ? 'Edit food' : 'New food'}</h1>
        <button type="button" onClick={onCancel} className="text-sm text-muted-foreground">Cancel</button>
      </header>

      <div className="space-y-3 rounded-3xl border border-border bg-card p-4">
        <button type="button" onClick={() => setShowPaste(!showPaste)} className="flex w-full items-center justify-center gap-2 rounded-xl border border-primary/40 py-2.5 text-sm font-medium text-primary">
          <ClipboardPaste className="size-4" /> Fill from a label
        </button>
        {showPaste ? (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Take a photo of the nutrition label. In Photos, press and hold the text, tap Select All, then Copy, and paste it here.</p>
            <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={5} placeholder="Calories 190 … Protein 21g"
              onPaste={(e) => { const text = e.clipboardData.getData('text'); if (text) { e.preventDefault(); setPaste(text); applyPaste(text); } }}
              className="w-full rounded-xl bg-background p-3 text-sm outline-none" />
            <button type="button" onClick={() => applyPaste(paste)} className="h-10 w-full rounded-xl bg-secondary text-sm font-medium">Read it</button>
          </div>
        ) : null}

        {d.barcode ? <p className="text-xs text-muted-foreground">Barcode {d.barcode} · saved with the food, so the next scan finds it.</p> : null}
        <label className="block space-y-1">
          <span className="block text-xs text-muted-foreground">Name</span>
          <input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="Protein bar (Costco)" className="h-12 w-full rounded-xl bg-background px-3 outline-none" />
        </label>
        {ref ? (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-background px-3 py-2 text-xs text-muted-foreground">
            <span>Typical {ref.name.toLowerCase()}: {ref.kcal} kcal · {ref.protein_g} g protein for {ref.serving}</span>
            <button type="button" onClick={useTypical} className="shrink-0 rounded-lg bg-secondary px-2.5 py-1.5 font-medium text-foreground">Use</button>
          </div>
        ) : null}
        <label className="block space-y-1">
          <span className="block text-xs text-muted-foreground">One serving is</span>
          <input value={d.serving} onChange={(e) => setD({ ...d, serving: e.target.value })} placeholder="1 bar, 6 wings, 1 cup" className="h-12 w-full rounded-xl bg-background px-3 outline-none" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          {num('kcal', 'Calories')}
          {num('protein_g', 'Protein (g)')}
          {num('carbs_g', 'Carbs (g)')}
          {num('fat_g', 'Fat (g)')}
        </div>
        <label className="flex items-center justify-between gap-3 rounded-xl bg-background px-3 py-3 text-sm">
          <span>
            <span className="block font-medium">Estimate</span>
            <span className="block text-xs text-muted-foreground">For restaurant food or a best guess. Look it up once; it is saved for next time.</span>
          </span>
          <input type="checkbox" checked={d.estimate} onChange={(e) => setD({ ...d, estimate: e.target.checked })} className="size-5 accent-[var(--primary)]" />
        </label>
      </div>

      {issues.length ? (
        <div role="alert" className="space-y-2 rounded-2xl border border-amber-300/40 bg-amber-300/10 p-3 text-sm">
          <p className="font-semibold text-amber-200">Are you sure? This looks off.</p>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            {issues.map((i) => <li key={i}>{i}</li>)}
          </ul>
          <div className="flex gap-2 pt-1">
            {ref ? <button type="button" onClick={useTypical} className="h-10 flex-1 rounded-xl bg-secondary text-sm font-medium">Use typical numbers</button> : null}
            <button type="button" onClick={() => onSave(d, warned!.thenLog)} className="h-10 flex-1 rounded-xl border border-amber-300/40 text-sm font-medium text-amber-200">Save anyway</button>
          </div>
        </div>
      ) : null}

      <button type="submit" className="h-12 w-full rounded-2xl bg-primary font-semibold text-primary-foreground">{initial.id ? 'Save' : 'Save and log one'}</button>
      {!initial.id ? (
        <button type="button" onClick={() => trySave(false)} className="h-11 w-full rounded-2xl text-sm font-medium text-muted-foreground">Save without logging</button>
      ) : onArchive ? (
        <button type="button" onClick={onArchive} className="h-11 w-full rounded-2xl text-sm font-medium text-destructive">Remove from my foods</button>
      ) : null}
    </form>
  );
}
