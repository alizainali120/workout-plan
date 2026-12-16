import { zonedWallTimeToISO } from '../dates';

/** A scale reading ready to insert as source 'scale'. */
export type ScaleRow = {
  measured_at: string;
  source: 'scale';
  weight_lb: number | null;
  body_fat_pct: number | null;
  bmi: number | null;
  raw_json: Record<string, number>;
};

export type ParseResult = { rows: ScaleRow[]; invalid: { line: number; reason: string }[]; duplicatesInFile: number };

const NUMERIC_COLUMNS = [
  'weight_lb', 'bmi', 'body_fat_pct', 'fat_free_lb', 'subcutaneous_fat_pct', 'visceral_fat',
  'body_water_pct', 'skeletal_muscle_pct', 'muscle_mass_lb', 'bone_mass_lb', 'protein_pct',
  'bmr_kcal', 'metabolic_age',
] as const;

/** Columns kept only in raw_json. Scale muscle numbers are not comparable with InBody. */
const RAW_ONLY = NUMERIC_COLUMNS.filter((c) => !['weight_lb', 'bmi', 'body_fat_pct'].includes(c));

function splitLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((v) => v.trim());
}

/** Parses the VeSync scale-history.csv export. Blank cells mean missing. */
export function parseScaleCsv(text: string, timeZone = 'America/Chicago'): ParseResult {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length === 0) throw new Error('The file is empty.');
  const header = splitLine(lines[0]).map((h) => h.toLowerCase());
  const col = (name: string) => header.indexOf(name);
  if (col('measured_at') < 0 || col('weight_lb') < 0) {
    throw new Error('Expected a scale-history.csv with measured_at and weight_lb columns.');
  }

  const rows: ScaleRow[] = [];
  const invalid: ParseResult['invalid'] = [];
  const seen = new Set<string>();
  let duplicatesInFile = 0;

  for (let i = 1; i < lines.length; i++) {
    const cells = splitLine(lines[i]);
    const lineNo = i + 1;
    let measured_at: string;
    try {
      const raw = cells[col('measured_at')] ?? '';
      // Accept an explicit offset too, though the export uses local wall time.
      measured_at = /[zZ]|[+-]\d{2}:?\d{2}$/.test(raw) ? new Date(raw).toISOString() : zonedWallTimeToISO(raw, timeZone);
    } catch {
      invalid.push({ line: lineNo, reason: 'Unreadable date' });
      continue;
    }

    const values: Record<string, number> = {};
    let bad = false;
    for (const name of NUMERIC_COLUMNS) {
      const idx = col(name);
      if (idx < 0) continue;
      const cell = cells[idx] ?? '';
      if (cell === '') continue;
      const n = Number(cell);
      if (!Number.isFinite(n) || n < 0) { bad = true; break; }
      values[name] = n;
    }
    if (bad) { invalid.push({ line: lineNo, reason: 'Non-numeric value' }); continue; }
    if (values.weight_lb === undefined && values.body_fat_pct === undefined) {
      invalid.push({ line: lineNo, reason: 'No weight or body fat' });
      continue;
    }
    if (values.weight_lb !== undefined && (values.weight_lb <= 0 || values.weight_lb >= 1000)) {
      invalid.push({ line: lineNo, reason: 'Weight out of range' });
      continue;
    }
    if (values.body_fat_pct !== undefined && values.body_fat_pct > 100) {
      invalid.push({ line: lineNo, reason: 'Body fat out of range' });
      continue;
    }
    if (seen.has(measured_at)) { duplicatesInFile++; continue; }
    seen.add(measured_at);

    const raw_json: Record<string, number> = {};
    for (const name of RAW_ONLY) if (values[name] !== undefined) raw_json[name] = values[name];
    rows.push({
      measured_at,
      source: 'scale',
      weight_lb: values.weight_lb ?? null,
      body_fat_pct: values.body_fat_pct ?? null,
      bmi: values.bmi ?? null,
      raw_json,
    });
  }
  return { rows, invalid, duplicatesInFile };
}
