'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useStore } from '@/lib/data/store';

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
    toast.success('Saved');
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
            <button type="button" onClick={save} className="h-12 w-full rounded-2xl bg-primary font-semibold text-primary-foreground">Save</button>
    </div>
  );
}
