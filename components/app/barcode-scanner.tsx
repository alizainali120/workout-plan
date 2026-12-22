'use client';
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { cleanBarcode } from '@/lib/barcode';

/**
 * Live camera barcode reader. iPhone Safari has no built-in BarcodeDetector,
 * so ZXing decodes the video frames; it is loaded only when the scanner opens.
 * Typing the digits works too, for when the camera will not focus.
 */
export function BarcodeScanner({ onCode, onClose }: { onCode(code: string): void; onClose(): void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');
  const [typed, setTyped] = useState('');
  const done = useRef(false);

  useEffect(() => {
    let stop: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]);
        const reader = new BrowserMultiFormatReader(hints);
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' } }, audio: false },
          video.current!,
          (result) => {
            const code = result ? cleanBarcode(result.getText()) : null;
            if (!code || done.current) return;
            done.current = true;
            navigator.vibrate?.(30);
            controls.stop();
            onCode(code);
          },
        );
        if (cancelled) controls.stop();
        stop = () => controls.stop();
      } catch (e) {
        const name = e instanceof Error ? e.name : '';
        setError(name === 'NotAllowedError' ? 'Camera access is off. Allow it in iPhone Settings, or type the numbers under the barcode.' : 'The camera could not start. Type the numbers under the barcode instead.');
      }
    })();
    return () => { cancelled = true; stop?.(); };
  }, [onCode]);

  const submitTyped = () => {
    const code = cleanBarcode(typed);
    if (code) onCode(code);
    else setError('A barcode is 8 to 14 digits.');
  };

  return (
    <section className="space-y-3 rounded-3xl border border-primary/30 bg-card p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Scan a barcode</h2>
        <button type="button" onClick={onClose} aria-label="Close scanner" className="grid size-9 place-items-center rounded-xl text-muted-foreground active:bg-accent"><X className="size-5" /></button>
      </div>
      {!error ? (
        <div className="relative overflow-hidden rounded-2xl bg-black">
          <video ref={video} playsInline muted className="aspect-[4/3] w-full object-cover" />
          <div aria-hidden className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-primary/80" />
        </div>
      ) : (
        <p className="rounded-2xl bg-secondary p-3 text-sm text-muted-foreground">{error}</p>
      )}
      <p className="text-xs text-muted-foreground">Hold the barcode flat and fill the line with it.</p>
      <form onSubmit={(e) => { e.preventDefault(); submitTyped(); }} className="flex gap-2">
        <input value={typed} onChange={(e) => setTyped(e.target.value)} inputMode="numeric" placeholder="Or type the numbers" className="h-11 min-w-0 flex-1 rounded-xl bg-background px-3 outline-none" />
        <button type="submit" className="h-11 rounded-xl bg-secondary px-4 text-sm font-medium">Look up</button>
      </form>
    </section>
  );
}
