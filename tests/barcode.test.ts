import { describe, expect, it } from 'vitest';
import { cleanBarcode, fromOpenFoodFacts, lookupBarcode, sameBarcode } from '@/lib/barcode';

describe('barcodes', () => {
  it('keeps digits only and checks the length', () => {
    expect(cleanBarcode(' 0 41196-91011 7 ')).toBe('041196910117');
    expect(cleanBarcode('123')).toBeNull();
  });
  it('treats a UPC-A code and its EAN-13 spelling as the same product', () => {
    expect(sameBarcode('041196910117', '0041196910117')).toBe(true);
    expect(sameBarcode(null, '0041196910117')).toBe(false);
  });
  it('uses per-serving numbers when the product lists a serving', () => {
    const f = fromOpenFoodFacts('0096619000000', {
      product_name: 'Protein Bar Chocolate Chip', brands: 'Kirkland Signature, Costco', serving_size: '60 g',
      nutriments: { 'energy-kcal_serving': 190, proteins_serving: 21, carbohydrates_serving: 22.4, fat_serving: 7, 'energy-kcal_100g': 317 },
    });
    expect(f).toEqual({ barcode: '0096619000000', name: 'Protein Bar Chocolate Chip (Kirkland Signature)', serving: '60 g', kcal: 190, protein_g: 21, carbs_g: 22.4, fat_g: 7 });
  });
  it('falls back to 100 g, and to kJ when kcal is missing', () => {
    const f = fromOpenFoodFacts('1234567890123', { product_name: 'Oats', nutriments: { energy_100g: 1590, proteins_100g: '13.2', carbohydrates_100g: 60, fat_100g: 7 } });
    expect(f).toMatchObject({ serving: '100 g', kcal: 380, protein_g: 13.2 });
  });
  it('returns null for a product without calories, or one Open Food Facts does not know', async () => {
    expect(fromOpenFoodFacts('1234567890123', { product_name: 'Mystery' })).toBeNull();
    const notFound = (async () => new Response(JSON.stringify({ status: 0 }), { status: 200 })) as typeof fetch;
    expect(await lookupBarcode('1234567890123', notFound)).toBeNull();
  });
});
