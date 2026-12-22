/**
 * Barcode → nutrition, from Open Food Facts (free, open data, no key).
 * Per serving when the product lists one, otherwise per 100 g.
 */
import type { Food } from './data/types';

export type ScannedFood = Pick<Food, 'name' | 'serving' | 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g'> & { barcode: string };

/** EAN-8, UPC-A (12), EAN-13 and GTIN-14 are digits only. */
export function cleanBarcode(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 6 && digits.length <= 14 ? digits : null;
}

/** A UPC-A code (12 digits) is an EAN-13 with a leading zero; match either spelling. */
export function sameBarcode(a: string | null | undefined, b: string): boolean {
  if (!a) return false;
  const pad = (s: string) => s.padStart(13, '0');
  return pad(a) === pad(b);
}

const r1 = (n: number) => Math.round(n * 10) / 10;

type Nutriments = Record<string, number | string | undefined>;
type OffProduct = { product_name?: string; product_name_en?: string; brands?: string; serving_size?: string; nutriments?: Nutriments };

const n = (v: unknown): number | null => {
  const x = typeof v === 'string' ? Number.parseFloat(v) : v;
  return typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null;
};

/** Turns an Open Food Facts product into a food, or null when it has no calories. */
export function fromOpenFoodFacts(barcode: string, p: OffProduct): ScannedFood | null {
  const nu = p.nutriments ?? {};
  const kcal = (basis: string) => n(nu[`energy-kcal_${basis}`]) ?? (n(nu[`energy_${basis}`]) !== null ? n(nu[`energy_${basis}`])! / 4.184 : null);
  const basis = p.serving_size && kcal('serving') !== null ? 'serving' : kcal('100g') !== null ? '100g' : null;
  if (!basis) return null;
  const brand = p.brands?.split(',')[0]?.trim();
  const title = (p.product_name_en || p.product_name || 'Scanned food').trim();
  const name = (brand && !title.toLowerCase().includes(brand.toLowerCase()) ? `${title} (${brand})` : title).slice(0, 120);
  return {
    barcode,
    name,
    serving: basis === 'serving' ? p.serving_size!.trim().slice(0, 60) : '100 g',
    kcal: Math.round(kcal(basis)!),
    protein_g: r1(n(nu[`proteins_${basis}`]) ?? 0),
    carbs_g: r1(n(nu[`carbohydrates_${basis}`]) ?? 0),
    fat_g: r1(n(nu[`fat_${basis}`]) ?? 0),
  };
}

const FIELDS = 'product_name,product_name_en,brands,serving_size,nutriments';

/**
 * Looks a barcode up. Returns null when the product is unknown or has no
 * nutrition; throws when Open Food Facts cannot be reached.
 */
export async function lookupBarcode(barcode: string, fetchImpl: typeof fetch = fetch, headers: HeadersInit = {}): Promise<ScannedFood | null> {
  const res = await fetchImpl(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=${FIELDS}`, { headers });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Open Food Facts answered ${res.status}`);
  const body = (await res.json()) as { status?: number; product?: OffProduct };
  return body.status === 1 && body.product ? fromOpenFoodFacts(barcode, body.product) : null;
}
