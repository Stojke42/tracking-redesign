import { useCallback, useEffect, useState } from 'react';
import { Car, Cpu } from 'lucide-react';
import { Field, Select } from '@/components/ui';
import { ImportModal } from '@/components/forms/ImportModal';
import { useDb } from '@/store/db';
import { useScope } from '@/hooks/useScope';
import { uid } from '@/lib/format';
import { normHeader, numOr, parseDate, pick, type ImportColumn, type ImportResult, type ImportRow } from '@/lib/importTable';
import type { GpsDevice, Vehicle, VehicleType } from '@/types';

const VEHICLE_TYPES: Record<VehicleType, string[]> = {
  car: ['Putničko vozilo', 'Putničko', 'Automobil', 'Auto'],
  van: ['Dostavno vozilo', 'Dostavno', 'Kombi', 'Van'],
  truck: ['Kamion', 'Teretno'],
  bus: ['Autobus', 'Bus', 'Minibus'],
  other: ['Ostalo', 'Drugo', 'Radna mašina'],
};
const FUELS: Record<string, string[]> = { Dizel: ['Diesel', 'D'], Benzin: ['Petrol', 'B'], Hibrid: ['Hybrid'], TNG: ['LPG', 'Plin'], Električno: ['Elektricno', 'EV', 'Struja'] };
const STATUS: Record<'active' | 'inactive', string[]> = { active: ['Aktivno', 'Aktivan', 'Da'], inactive: ['Neaktivno', 'Neaktivan', 'Van upotrebe', 'Ne'] };

const VEHICLE_COLUMNS: ImportColumn[] = [
  { key: 'registration', label: 'Registracija', required: true, aliases: ['Registarska oznaka', 'Reg. oznaka', 'Tablice', 'Reg'], example: 'BT-123-AB' },
  { key: 'make', label: 'Proizvođač', required: true, aliases: ['Marka', 'Proizvodjac'], example: 'Škoda' },
  { key: 'model', label: 'Model', required: true, example: 'Octavia' },
  { key: 'type', label: 'Tip vozila', aliases: ['Tip', 'Vrsta'], example: 'Putničko vozilo', hint: 'Putničko, Dostavno, Kamion, Autobus, Ostalo' },
  { key: 'group', label: 'Grupa', example: 'Monteri', hint: 'naziv grupe; prazno = podrazumevana grupa' },
  { key: 'year', label: 'Godište', aliases: ['Godina proizvodnje', 'Godina'], example: '2022' },
  { key: 'vin', label: 'VIN', aliases: ['VIN (broj šasije)', 'Broj šasije', 'Šasija'], example: 'TMBJJ7NE8L0123456' },
  { key: 'color', label: 'Boja', example: 'Bela' },
  { key: 'fuelType', label: 'Gorivo', aliases: ['Vrsta goriva'], example: 'Dizel', hint: 'Dizel, Benzin, Hibrid, TNG, Električno' },
  { key: 'tankCapacity', label: 'Rezervoar (L)', aliases: ['Zapremina rezervoara (L)', 'Zapremina rezervoara', 'Rezervoar'], example: '50' },
  { key: 'normative', label: 'Normativ (L/100 km)', aliases: ['Normativ', 'Potrošnja'], example: '6,5' },
  { key: 'odometer', label: 'Kilometraža (km)', aliases: ['Kilometraža', 'Km', 'Odometar'], example: '125000' },
  { key: 'speedLimit', label: 'Ograničenje brzine (km/h)', aliases: ['Ograničenje brzine', 'Max brzina'], example: '130' },
  { key: 'engine', label: 'Motor', example: '2.0 TDI' },
  { key: 'power', label: 'Snaga (kW)', aliases: ['Snaga'], example: '110' },
  { key: 'seats', label: 'Broj sedišta', aliases: ['Sedišta'], example: '5' },
  { key: 'maxLoadKg', label: 'Nosivost (kg)', aliases: ['Nosivost'], example: '500' },
  { key: 'driver', label: 'Podrazumevani vozač', aliases: ['Vozač'], example: 'Marko Nikolić', hint: 'ime i prezime ili email' },
  { key: 'registrationExpiry', label: 'Registracija važi do', aliases: ['Istek registracije'], example: '31.03.2027' },
  { key: 'status', label: 'Status', example: 'Aktivno', hint: 'Aktivno ili Neaktivno' },
  { key: 'imei', label: 'IMEI GPS uređaja', aliases: ['IMEI', 'GPS uređaj'], example: '352093081234567', hint: 'uređaj sa lagera koji se ugrađuje' },
  { key: 'notes', label: 'Napomena', aliases: ['Napomene'] },
];

type VehicleImport = { vehicle: Vehicle; deviceId: string | null };

export function VehicleImportModal({ open, onClose, defaultGroupId }: { open: boolean; onClose: () => void; defaultGroupId?: string }) {
  const scope = useScope();
  const db = useDb((s) => s.db);
  const importRecords = useDb((s) => s.importRecords);
  const assignDevice = useDb((s) => s.assignDevice);
  const [groupId, setGroupId] = useState('');
  useEffect(() => {
    if (open) setGroupId(defaultGroupId && scope.groups.some((g) => g.id === defaultGroupId) ? defaultGroupId : scope.groups[0]?.id ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const canDevices = scope.can('devices.manage');

  const validate = useCallback(
    (rows: ImportRow[]): ImportResult<VehicleImport>[] => {
      const regs = new Set(db.vehicles.map((v) => v.registration.toUpperCase()));
      const vins = new Set(db.vehicles.map((v) => v.vin.toUpperCase()).filter(Boolean));
      const usedImei = new Set<string>();
      const fileRegs = new Set<string>();
      const fileVins = new Set<string>();
      const groupByName = new Map(scope.groups.map((g) => [normHeader(g.name), g]));
      return rows.map((r) => {
        const errors: string[] = [];
        const warnings: string[] = [];
        const reg = (r.registration ?? '').toUpperCase().replace(/\s+/g, '-');
        if (!reg) errors.push('Registracija je obavezna');
        else if (fileRegs.has(reg)) errors.push(`Registracija ${reg} se ponavlja u tabeli`);
        else if (regs.has(reg)) errors.push(`Vozilo ${reg} već postoji`);
        if (!r.make) errors.push('Proizvođač je obavezan');
        if (!r.model) errors.push('Model je obavezan');
        const g = r.group ? groupByName.get(normHeader(r.group)) : scope.groups.find((x) => x.id === groupId);
        if (!g) errors.push(r.group ? `Grupa „${r.group}” ne postoji ili nije u vašem opsegu` : 'Izaberite podrazumevanu grupu');
        const type = r.type ? pick(r.type, VEHICLE_TYPES) : 'car';
        if (!type) errors.push(`Nepoznat tip vozila „${r.type}”`);
        const fuel = r.fuelType ? pick(r.fuelType, FUELS) : 'Dizel';
        if (!fuel) errors.push(`Nepoznata vrsta goriva „${r.fuelType}”`);
        const status = r.status ? pick(r.status, STATUS) : 'active';
        if (!status) errors.push(`Nepoznat status „${r.status}”`);
        const vin = (r.vin ?? '').toUpperCase().replace(/\s/g, '');
        if (vin && vin.length !== 17) errors.push('VIN mora imati 17 karaktera');
        else if (vin && fileVins.has(vin)) errors.push(`VIN ${vin} se ponavlja u tabeli`);
        else if (vin && vins.has(vin)) errors.push(`VIN ${vin} već postoji`);
        const nums = { year: numOr(r.year, new Date().getFullYear()), tankCapacity: numOr(r.tankCapacity, 50), normative: numOr(r.normative, 6), odometer: numOr(r.odometer, 0), speedLimit: numOr(r.speedLimit, 130), power: numOr(r.power, 0), seats: numOr(r.seats, 5), maxLoadKg: numOr(r.maxLoadKg, 500) };
        for (const [k, v] of Object.entries(nums)) if (v === null) errors.push(`Neispravan broj u koloni „${VEHICLE_COLUMNS.find((c) => c.key === k)!.label}”`);
        if (nums.normative !== null && nums.normative <= 0) errors.push('Normativ mora biti veći od 0');
        const expiry = r.registrationExpiry ? parseDate(r.registrationExpiry) : new Date(Date.now() + 300 * 86400000).toISOString();
        if (!expiry) errors.push(`Neispravan datum „${r.registrationExpiry}” (koristite 31.03.2027)`);

        let driverId: string | null = null;
        if (r.driver && g) {
          const n = normHeader(r.driver);
          const d = scope.employees.find((e) => e.customerId === g.customerId && (normHeader(`${e.firstName} ${e.lastName}`) === n || normHeader(`${e.lastName} ${e.firstName}`) === n || e.email.toLowerCase() === r.driver.toLowerCase()));
          if (d) driverId = d.id;
          else warnings.push(`Vozač „${r.driver}” nije pronađen – vozilo će biti bez vozača`);
        }
        let deviceId: string | null = null;
        if (r.imei && g) {
          const dev = db.gpsDevices.find((d) => d.imei === r.imei.replace(/\D/g, ''));
          if (!dev) warnings.push(`GPS uređaj ${r.imei} ne postoji – vozilo će biti bez uređaja`);
          else if (!canDevices) warnings.push('Nemate dozvolu za dodelu GPS uređaja – uređaj neće biti dodeljen');
          else if (dev.vehicleId) warnings.push(`Uređaj ${dev.imei} je već na vozilu ${db.vehicles.find((v) => v.id === dev.vehicleId)?.registration ?? ''} – neće biti dodeljen`);
          else if (dev.customerId !== g.customerId) warnings.push(`Uređaj ${dev.imei} pripada drugom klijentu – neće biti dodeljen`);
          else if (usedImei.has(dev.imei)) errors.push(`IMEI ${dev.imei} se ponavlja u tabeli`);
          else deviceId = dev.id;
          if (deviceId) usedImei.add(dev!.imei);
        }

        const valid = !errors.length && g && type && fuel && status && expiry;
        if (reg) fileRegs.add(reg);
        if (vin) fileVins.add(vin);
        const item: VehicleImport | null = valid
          ? {
              deviceId,
              vehicle: {
                id: uid('v'), customerId: g.customerId, groupId: g.id, registration: reg, name: `${r.make} ${r.model}`.trim(), type, make: r.make, model: r.model,
                year: nums.year!, vin, color: r.color || 'Bela', fuelType: fuel, tankCapacity: nums.tankCapacity!, normative: nums.normative!, odometer: nums.odometer!,
                defaultDriverId: driverId, status, gpsDeviceId: null, speedLimit: nums.speedLimit!, engine: r.engine ?? '', power: nums.power!, seats: nums.seats!,
                maxLoadKg: nums.maxLoadKg!, registrationExpiry: expiry, notes: r.notes ?? '',
              },
            }
          : null;
        return { item, errors, warnings, label: [reg, `${r.make ?? ''} ${r.model ?? ''}`.trim()].filter(Boolean).join(' · ') };
      });
    },
    [db.vehicles, db.gpsDevices, scope.groups, scope.employees, groupId, canDevices],
  );

  const onImport = (items: VehicleImport[]) => {
    const n = importRecords('vehicles', items.map((i) => i.vehicle), 'vehicles.edit', 'Uvezena vozila iz tabele');
    if (n) {
      const added = new Set(useDb.getState().db.vehicles.map((v) => v.id));
      for (const i of items) if (i.deviceId && added.has(i.vehicle.id)) assignDevice(i.deviceId, i.vehicle.id);
    }
    return n;
  };

  return (
    <ImportModal
      open={open}
      onClose={onClose}
      icon={Car}
      title="Uvoz vozila iz tabele"
      entityLabel="vozila"
      templateName="sablon-uvoz-vozila"
      columns={VEHICLE_COLUMNS}
      validate={validate}
      onImport={onImport}
      settings={
        <Field label="Podrazumevana grupa" hint="Za redove u kojima kolona „Grupa” nije popunjena">
          <Select value={groupId} onChange={(e) => setGroupId(e.target.value)}>
            {scope.groups.map((g) => <option key={g.id} value={g.id}>{g.name}{scope.customers.length > 1 ? ` (${scope.customers.find((c) => c.id === g.customerId)?.name})` : ''}</option>)}
          </Select>
        </Field>
      }
    />
  );
}

// ------------------------------------------------------------------ GPS devices

export const DEVICE_MODELS = ['Teltonika FMB920', 'Teltonika FMC130', 'Teltonika FMC650', 'Ruptela FM-Eco4+', 'Queclink GV300'];
export const deviceSupports = (model: string) =>
  model.includes('FMB920') || model.includes('GV300')
    ? ['coords', 'speed', 'ignition', 'extVoltage', 'battery', 'gsm', 'satellites', 'odometer', 'din', 'dout']
    : ['coords', 'speed', 'ignition', 'extVoltage', 'battery', 'gsm', 'satellites', 'odometer', 'din', 'dout', 'rpm', 'fuel'];

const DEVICE_COLUMNS: ImportColumn[] = [
  { key: 'model', label: 'Model', required: true, aliases: ['Model uređaja', 'Tip uređaja'], example: 'Teltonika FMC130' },
  { key: 'imei', label: 'IMEI', required: true, example: '352093081234567', hint: 'tačno 15 cifara' },
  { key: 'serial', label: 'Serijski broj', aliases: ['Serijski br.', 'SN', 'Serial'], example: 'SN81234567' },
  { key: 'firmware', label: 'Firmware', aliases: ['FW', 'Verzija firmvera'], example: '03.29.01.Rev.02' },
  { key: 'simNumber', label: 'SIM broj', aliases: ['SIM', 'Broj telefona', 'MSISDN'], example: '+381 64 1234567' },
  { key: 'simOperator', label: 'Operater', aliases: ['SIM operater', 'Mreža'], example: 'mts' },
  { key: 'customer', label: 'Klijent', aliases: ['Kupac', 'Firma'], hint: 'naziv klijenta; prazno = podrazumevani' },
  { key: 'vehicle', label: 'Registracija vozila', aliases: ['Vozilo', 'Registracija'], example: 'BT-123-AB', hint: 'prazno = uređaj ide na lager' },
  { key: 'status', label: 'Status', hint: 'Na lageru ili U kvaru (za uređaje bez vozila)' },
  { key: 'notes', label: 'Napomena', aliases: ['Napomene'] },
];

type DeviceImport = { device: GpsDevice; vehicleId: string | null };

export function DeviceImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const scope = useScope();
  const db = useDb((s) => s.db);
  const importRecords = useDb((s) => s.importRecords);
  const assignDevice = useDb((s) => s.assignDevice);
  const [customerId, setCustomerId] = useState('');
  useEffect(() => {
    if (open) setCustomerId(scope.customers[0]?.id ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const validate = useCallback(
    (rows: ImportRow[]): ImportResult<DeviceImport>[] => {
      const imeis = new Set(db.gpsDevices.map((d) => d.imei));
      const fileImeis = new Set<string>();
      const usedVehicles = new Set<string>();
      return rows.map((r) => {
        const errors: string[] = [];
        const warnings: string[] = [];
        const imei = (r.imei ?? '').replace(/\D/g, '');
        const mn = normHeader(r.model ?? '');
        const model = (mn && DEVICE_MODELS.find((m) => normHeader(m) === mn || normHeader(m).endsWith(mn))) || (r.model ?? '').trim();
        if (!model) errors.push('Model je obavezan');
        else if (!DEVICE_MODELS.includes(model)) warnings.push(`Model „${model}” nije na spisku poznatih modela`);
        if (!imei) errors.push('IMEI je obavezan');
        else if (imei.length !== 15) errors.push('IMEI mora imati tačno 15 cifara');
        else if (fileImeis.has(imei)) errors.push(`IMEI ${imei} se ponavlja u tabeli`);
        else if (imeis.has(imei)) errors.push(`Uređaj sa IMEI ${imei} već postoji`);
        const customer = r.customer ? scope.customers.find((c) => normHeader(c.name) === normHeader(r.customer)) : scope.customers.find((c) => c.id === customerId);
        if (!customer) errors.push(r.customer ? `Klijent „${r.customer}” ne postoji ili nije u vašem opsegu` : 'Izaberite podrazumevanog klijenta');
        let vehicleId: string | null = null;
        if (r.vehicle) {
          const reg = r.vehicle.toUpperCase().replace(/\s+/g, '-');
          const v = scope.vehicles.find((x) => x.registration.toUpperCase() === reg);
          if (!v) errors.push(`Vozilo ${reg} ne postoji ili nije u vašem opsegu`);
          else if (customer && v.customerId !== customer.id) errors.push(`Vozilo ${reg} pripada drugom klijentu`);
          else if (usedVehicles.has(v.id)) errors.push(`Vozilo ${reg} se ponavlja u tabeli`);
          else {
            vehicleId = v.id;
            if (v.gpsDeviceId) warnings.push(`Vozilo ${reg} već ima uređaj ${db.gpsDevices.find((d) => d.id === v.gpsDeviceId)?.imei ?? ''} – on se vraća na lager`);
          }
        }
        const st = r.status ? pick(r.status, { stock: ['Na lageru', 'Lager', 'Nov'], faulty: ['U kvaru', 'Kvar', 'Neispravan'] }) : 'stock';
        if (!st) errors.push(`Nepoznat status „${r.status}” (Na lageru ili U kvaru)`);
        if (st === 'faulty' && vehicleId) errors.push('Uređaj u kvaru ne može se ugraditi u vozilo');
        const valid = !errors.length && customer && st;
        if (imei) fileImeis.add(imei);
        if (valid && vehicleId) usedVehicles.add(vehicleId);
        return {
          errors,
          warnings,
          label: [imei || r.imei, model, r.vehicle ? `→ ${r.vehicle.toUpperCase().replace(/\s+/g, '-')}` : ''].filter(Boolean).join(' · '),
          item: valid
            ? {
                vehicleId,
                device: {
                  id: uid('d'), customerId: customer.id, model, imei, serial: r.serial || `SN${imei.slice(-8)}`, firmware: r.firmware || '03.29.01.Rev.02', vehicleId: null,
                  simNumber: r.simNumber ?? '', simOperator: r.simOperator || 'mts', installedAt: null, status: st, supports: deviceSupports(model), primary: true, notes: r.notes ?? '',
                },
              }
            : null,
        };
      });
    },
    [db.gpsDevices, scope.customers, scope.vehicles, customerId],
  );

  const onImport = (items: DeviceImport[]) => {
    const n = importRecords('gpsDevices', items.map((i) => i.device), 'devices.manage', 'Uvezeni GPS uređaji iz tabele');
    if (n) {
      const added = new Set(useDb.getState().db.gpsDevices.map((d) => d.id));
      for (const i of items) if (i.vehicleId && added.has(i.device.id)) assignDevice(i.device.id, i.vehicleId);
    }
    return n;
  };

  return (
    <ImportModal
      open={open}
      onClose={onClose}
      icon={Cpu}
      title="Uvoz GPS uređaja iz tabele"
      entityLabel="uređaja"
      templateName="sablon-uvoz-gps-uredjaja"
      columns={DEVICE_COLUMNS}
      validate={validate}
      onImport={onImport}
      settings={
        scope.customers.length > 1 ? (
          <Field label="Podrazumevani klijent" hint="Za redove u kojima kolona „Klijent” nije popunjena">
            <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              {scope.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        ) : undefined
      }
    />
  );
}
