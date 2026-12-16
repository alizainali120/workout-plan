'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useData, useStore } from '@/lib/data/store';
import { todayIn, zonedWallTimeToISO } from '@/lib/dates';

const parse = (v: string) => (v.trim() === '' ? null : Number(v));

/** Monday morning: waist at the navel and body weight. Either is optional. */
export function MondayCheckForm({ onSaved }: { onSaved?(): void }) {
  const store = useStore();
  const [waist, setWaist] = useState('');
  const [weight, setWeight] = useState('');

  const save = () => {
    const w = parse(waist);
    const lb = parse(weight);
    if ((w !== null && !(w > 15 && w < 70)) || (lb !== null && !(lb > 50 && lb < 600)) || (w === null && lb === null)) {
      toast.error('Enter your waist in inches and/or weight in lb.');
      return;
    }
    const now = new Date().toISOString();
    store.saveMeasurement({
      id: crypto.randomUUID(), measured_at: now, source: 'manual', weight_lb: lb, waist_in: w,
      body_fat_pct: null, skeletal_muscle_lb: null, body_fat_mass_lb: null, bmi: null,
    });
    setWaist('');
    setWeight('');
    toast.success('Monday check saved');
    onSaved?.();
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="waist">Waist at navel (in)</Label>
          <Input id="waist" inputMode="decimal" type="number" step="0.25" value={waist} onChange={(e) => setWaist(e.target.value)} className="h-12 rounded-xl text-lg" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="weight">Weight (lb)</Label>
          <Input id="weight" inputMode="decimal" type="number" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} className="h-12 rounded-xl text-lg" />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Relaxed, after a normal exhale, tape level.</p>
      <button type="button" onClick={save} className="h-12 w-full rounded-2xl bg-primary font-semibold text-primary-foreground">Save</button>
    </div>
  );
}

/** Manual InBody scan entry. */
export function InBodyForm({ onSaved }: { onSaved?(): void }) {
  const data = useData();
  const store = useStore();
  const [f, setF] = useState({ date: todayIn(data.settings.timezone), weight: '', smm: '', fatMass: '', pct: '', bmi: '' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const save = () => {
    const pct = parse(f.pct);
    const smm = parse(f.smm);
    if (!f.date || pct === null || smm === null || pct > 70 || smm <= 0) {
      toast.error('Date, skeletal muscle mass and body fat % are required.');
      return;
    }
    const measured_at = zonedWallTimeToISO(`${f.date}T08:00:00`, data.settings.timezone);
    if (data.measurements.some((m) => m.source === 'inbody' && m.measured_at === measured_at)) {
      toast.error('There is already a scan on that date.');
      return;
    }
    store.saveMeasurement({
      id: crypto.randomUUID(), measured_at, source: 'inbody', weight_lb: parse(f.weight), waist_in: null,
      body_fat_pct: pct, skeletal_muscle_lb: smm, body_fat_mass_lb: parse(f.fatMass), bmi: parse(f.bmi),
    });
    toast.success('InBody scan saved');
    onSaved?.();
  };

  const field = (k: keyof typeof f, label: string, step = '0.1') => (
    <div className="space-y-1.5">
      <Label htmlFor={`ib-${k}`}>{label}</Label>
      <Input id={`ib-${k}`} type="number" inputMode="decimal" step={step} value={f[k]} onChange={set(k)} className="h-12 rounded-xl text-lg" />
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="ib-date">Scan date</Label>
        <Input id="ib-date" type="date" value={f.date} onChange={set('date')} className="h-12 rounded-xl" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {field('pct', 'Body fat %')}
        {field('smm', 'Skeletal muscle (lb)')}
        {field('fatMass', 'Body fat mass (lb)')}
        {field('weight', 'Weight (lb)')}
        {field('bmi', 'BMI')}
      </div>
      <p className="text-xs text-muted-foreground">Same time of day, before eating, no workout beforehand.</p>
      <button type="button" onClick={save} className="h-12 w-full rounded-2xl bg-primary font-semibold text-primary-foreground">Save scan</button>
    </div>
  );
}
