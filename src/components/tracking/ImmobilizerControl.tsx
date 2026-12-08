import { Lock, LockOpen, Hourglass, X } from 'lucide-react';
import { Badge, Button, cn } from '@/components/ui';
import { useDb } from '@/store/db';
import { useLive } from '@/store/live';
import { useLookups, useScope } from '@/hooks/useScope';
import { confirmDialog, toast } from '@/store/toast';
import { fmtRelative } from '@/lib/format';
import type { Vehicle } from '@/types';

/** Why a block can't be applied right away (null = it can). */
export function blockDelayReason(state: string | undefined, speed: number | undefined): string | null {
  if (!state || state === 'nogps') return 'nema veze sa GPS uređajem';
  if (state === 'offline') return 'uređaj trenutno nema komunikaciju';
  if (state === 'moving' || (speed ?? 0) > 0) return 'vozilo je u pokretu';
  return null;
}

/**
 * Block / unblock button for the immobilizer (DOUT1). Blocking a moving vehicle is queued and applied
 * when it stops, so the engine is never cut while driving.
 */
export function ImmobilizerControl({ vehicle: v, compact = false, className }: { vehicle: Vehicle; compact?: boolean; className?: string }) {
  const scope = useScope();
  const { empName } = useLookups();
  const live = useLive((s) => s.positions[v.id]);
  const idents = useDb((s) => s.db.driverIdentifications);
  const setImmobilizer = useDb((s) => s.setImmobilizer);
  if (!v.immobilizer || !scope.can('vehicles.immobilize') || !scope.vehicleIds.has(v.id) || scope.sharedVehicleIds.has(v.id)) return null;

  const driver = empName(idents.find((i) => i.vehicleId === v.id)?.activeDriverId ?? v.defaultDriverId);
  const delay = blockDelayReason(live?.state, live?.speed);
  const size = compact ? 'sm' : 'sm';

  const block = async () => {
    const ok = await confirmDialog({
      title: `Blokirati vozilo ${v.registration}?`,
      description: delay
        ? `Komanda se šalje odmah, ali se blokada primenjuje tek kad se vozilo zaustavi (${delay}${live?.speed ? `, trenutno ${live.speed} km/h` : ''}). Motor se nikad ne gasi u vožnji. Vozač: ${driver}.`
        : `Imobilizator (DOUT1) se uključuje odmah i paljenje motora postaje onemogućeno dok se vozilo ne odblokira. Vozač: ${driver}.`,
      confirmLabel: delay ? 'Zakaži blokadu' : 'Blokiraj vozilo',
      tone: 'danger',
    });
    if (!ok) return;
    const r = setImmobilizer(v.id, 'block', !delay);
    if (r === 'blocked') toast.success('Vozilo je blokirano', `${v.registration} – paljenje motora je onemogućeno.`);
    if (r === 'pending') toast.info('Blokada na čekanju', `${v.registration} će biti blokirano čim se zaustavi.`);
  };
  const unblock = async () => {
    const ok = await confirmDialog({ title: `Odblokirati vozilo ${v.registration}?`, description: 'Imobilizator (DOUT1) se isključuje i vozilo ponovo može da se upali.', confirmLabel: 'Odblokiraj', tone: 'primary' });
    if (ok && setImmobilizer(v.id, 'unblock', true)) toast.success('Vozilo je odblokirano', v.registration);
  };
  const cancel = () => {
    if (setImmobilizer(v.id, 'cancel', true)) toast.info('Blokada otkazana', v.registration);
  };

  const since = v.immobilizerChangedAt ? `${fmtRelative(new Date(v.immobilizerChangedAt).getTime())}${v.immobilizerChangedBy ? ` · ${v.immobilizerChangedBy}` : ''}` : null;

  if (v.immobilizerActive)
    return (
      <div className={cn('flex flex-wrap items-center gap-2', className)}>
        <Badge tone="red" icon={Lock}>Vozilo blokirano</Badge>
        {!compact && since && <span className="text-xs text-tertiary">{since}</span>}
        <Button size={size} variant="outline" icon={LockOpen} onClick={unblock} className={compact ? 'flex-1' : undefined}>Odblokiraj</Button>
      </div>
    );
  if (v.immobilizerPending)
    return (
      <div className={cn('flex flex-wrap items-center gap-2', className)}>
        <Badge tone="amber" icon={Hourglass}>Blokada na čekanju</Badge>
        {!compact && <span className="text-xs text-tertiary">primeniće se kad se vozilo zaustavi{since ? ` · ${since}` : ''}</span>}
        <Button size={size} variant="outline" icon={X} onClick={cancel} className={compact ? 'flex-1' : undefined}>Otkaži blokadu</Button>
      </div>
    );
  return (
    <Button size={size} variant="outline" icon={Lock} onClick={block} className={cn('text-red-700 ring-red-200 hover:bg-red-50 dark:text-red-300', className)} title={delay ? `Blokada će sačekati: ${delay}` : 'Uključuje imobilizator (DOUT1)'}>
      Blokiraj vozilo
    </Button>
  );
}
