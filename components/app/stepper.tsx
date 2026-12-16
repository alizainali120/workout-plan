'use client';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

type Props = {
  value: number | null;
  step: number;
  onChange: (v: number | null) => void;
  label: string;
  suffix?: string;
  min?: number;
  max?: number;
  disabled?: boolean;
  integer?: boolean;
};

/** Thumb-sized −/+ stepper with a large editable number in the middle. */
export function Stepper({ value, step, onChange, label, suffix, min = 0, max = 2000, disabled, integer }: Props) {
  const clamp = (v: number) => Math.min(max, Math.max(min, integer ? Math.round(v) : Math.round(v * 10) / 10));
  return (
    <div className={cn('flex items-center rounded-2xl bg-secondary/70', disabled && 'opacity-60')}>
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        disabled={disabled}
        onClick={() => onChange(clamp((value ?? 0) - step))}
        className="grid h-11 w-8 shrink-0 place-items-center rounded-2xl text-muted-foreground active:bg-accent"
      >
        <Minus className="size-4" />
      </button>
      <label className="flex min-w-0 flex-1 items-baseline justify-center">
        <span className="sr-only">{label}</span>
        <input
          type="number"
          inputMode={integer ? 'numeric' : 'decimal'}
          value={value ?? ''}
          placeholder="–"
          disabled={disabled}
          onChange={(e) => onChange(e.target.value === '' ? null : clamp(Number(e.target.value)))}
          onFocus={(e) => e.target.select()}
          className="tabular w-full min-w-0 appearance-none bg-transparent text-center text-xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        {suffix ? <span className="-ml-1 pr-1 text-xs text-muted-foreground">{suffix}</span> : null}
      </label>
      <button
        type="button"
        aria-label={`Increase ${label}`}
        disabled={disabled}
        onClick={() => onChange(clamp((value ?? 0) + step))}
        className="grid h-11 w-8 shrink-0 place-items-center rounded-2xl text-muted-foreground active:bg-accent"
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}
