import { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { Button, Modal, cn } from '@/components/ui';
import { useDb } from '@/store/db';
import { toast } from '@/store/toast';
import type { InventoryItem } from '@/types';

/** Leave this much of the ~5 MB localStorage quota free for the rest of the app's data. */
const STORAGE_BUDGET = 4_400_000;

function storageUsed() {
  let n = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    n += k.length + (localStorage.getItem(k)?.length ?? 0);
  }
  return n;
}

/** Downscale and re-encode an image file as JPEG so it fits comfortably in browser storage. */
export function compressImage(file: File, maxDim = 1280, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(1, maxDim / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Datoteka nije slika ili je oštećena.'));
    };
    img.src = url;
  });
}

/** Photo of the vehicle: the first photo of its newest active branding record. */
export function vehiclePhotoFrom(inventory: InventoryItem[], vehicleId: string): string | null {
  let best: InventoryItem | null = null;
  for (const i of inventory) {
    if (i.category !== 'branding' || i.vehicleId !== vehicleId || i.status !== 'active' || !i.photos?.length) continue;
    const d = String(i.attributes.appliedAt ?? i.createdAt);
    if (!best || d > String(best.attributes.appliedAt ?? best.createdAt)) best = i;
  }
  return best?.photos?.[0] ?? null;
}

export function useVehiclePhoto(vehicleId: string | null | undefined) {
  const inventory = useDb((s) => s.db.inventory);
  return useMemo(() => (vehicleId ? vehiclePhotoFrom(inventory, vehicleId) : null), [inventory, vehicleId]);
}

/** Drop zone + thumbnails for adding/removing photos in a form. */
export function PhotoPicker({ value, onChange, max = 6, hint }: { value: string[]; onChange: (v: string[]) => void; max?: number; hint?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [view, setView] = useState<number | null>(null);
  const add = async (files: FileList | File[] | null) => {
    const list = Array.from(files ?? []).filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    const room = max - value.length;
    if (room <= 0) return toast.error('Dostignut je maksimalan broj slika', `Najviše ${max}.`);
    setBusy(true);
    const out: string[] = [];
    try {
      for (const f of list.slice(0, room)) out.push(await compressImage(f));
    } catch (e) {
      toast.error('Slika nije dodata', (e as Error).message);
    }
    setBusy(false);
    const added = out.reduce((s, x) => s + x.length, 0);
    if (storageUsed() + added > STORAGE_BUDGET) {
      toast.error('Nema dovoljno prostora za slike', 'Memorija pregledača je skoro puna – obrišite neke starije slike.');
      return;
    }
    if (list.length > room) toast.info(`Dodato ${room} od ${list.length} slika`, `Najviše ${max} po zapisu.`);
    onChange([...value, ...out]);
  };
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {value.map((src, i) => (
          <div key={i} className="group relative h-20 w-28 overflow-hidden rounded-lg ring-1 ring-secondary">
            <button type="button" onClick={() => setView(i)} className="h-full w-full" aria-label={`Prikaži sliku ${i + 1}`}>
              <img src={src} alt="" className="h-full w-full object-cover" />
            </button>
            {i === 0 && max > 1 && <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] font-medium text-white">glavna</span>}
            <button
              type="button"
              onClick={() => onChange(value.filter((_, j) => j !== i))}
              className="absolute top-1 right-1 rounded-md bg-black/60 p-1 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100"
              aria-label={`Ukloni sliku ${i + 1}`}
            >
              <Trash2 size={12} />
            </button>
          </div>
        ))}
        {value.length < max && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
            className={cn('flex h-20 min-w-28 flex-1 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-3 text-xs text-tertiary transition hover:border-brand hover:text-brand-secondary', drag ? 'border-brand bg-brand-primary' : 'border-secondary')}
          >
            {busy ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={18} />}
            {busy ? 'Obrada…' : value.length ? 'Dodaj još' : 'Dodaj sliku ili prevuci ovde'}
          </button>
        )}
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      </div>
      {hint && <p className="mt-1.5 text-xs text-tertiary">{hint}</p>}
      <PhotoViewer photos={value} index={view} onIndex={setView} />
    </div>
  );
}

/** Thumbnail grid that opens a full-size viewer. */
export function PhotoGallery({ photos, className }: { photos: string[]; className?: string }) {
  const [view, setView] = useState<number | null>(null);
  if (!photos.length) return null;
  return (
    <>
      <div className={cn('grid grid-cols-3 gap-2', className)}>
        {photos.map((src, i) => (
          <button key={i} type="button" onClick={() => setView(i)} className="aspect-4/3 overflow-hidden rounded-lg ring-1 ring-secondary transition hover:opacity-90" aria-label={`Prikaži sliku ${i + 1}`}>
            <img src={src} alt="" className="h-full w-full object-cover" />
          </button>
        ))}
      </div>
      <PhotoViewer photos={photos} index={view} onIndex={setView} />
    </>
  );
}

export function PhotoViewer({ photos, index, onIndex, title }: { photos: string[]; index: number | null; onIndex: (i: number | null) => void; title?: string }) {
  if (index === null || !photos[index]) return null;
  const n = photos.length;
  return (
    <Modal open onClose={() => onIndex(null)} title={title ?? `Slika ${index + 1} od ${n}`} size="xl">
      <div
        className="relative flex items-center justify-center bg-black/90"
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') onIndex((index - 1 + n) % n);
          if (e.key === 'ArrowRight') onIndex((index + 1) % n);
        }}
      >
        <img src={photos[index]} alt="" className="max-h-[70vh] w-auto object-contain" />
        {n > 1 && (
          <>
            <Button variant="outline" size="icon-sm" icon={ChevronLeft} onClick={() => onIndex((index - 1 + n) % n)} className="absolute left-3" aria-label="Prethodna slika" />
            <Button variant="outline" size="icon-sm" icon={ChevronRight} onClick={() => onIndex((index + 1) % n)} className="absolute right-3" aria-label="Sledeća slika" />
          </>
        )}
      </div>
    </Modal>
  );
}

