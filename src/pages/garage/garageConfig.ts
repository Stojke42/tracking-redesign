import {
  BadgeCheck,
  Car,
  CircleDot,
  Cpu,
  CreditCard,
  Disc3,
  FileClock,
  FireExtinguisher,
  HeartPulse,
  Nfc,
  Paintbrush,
  ShieldCheck,
  TriangleAlert,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { InventoryCategory, ServiceKind } from '@/types';

export interface FieldDef {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select' | 'provider';
  /** For type 'provider': which kinds of service providers the registry offers. */
  kinds?: ServiceKind[];
  options?: string[];
  attr?: boolean;
  required?: boolean;
  suffix?: string;
}

export interface CategoryConfig {
  id: InventoryCategory;
  label: string;
  singular: string;
  icon: LucideIcon;
  color: string;
  description: string;
  statuses: string[];
  hasValidity?: boolean;
  validityLabel?: string;
  assignTo: 'vehicle' | 'employee';
  fields: FieldDef[];
  columns: string[];
  /** Records of this category can carry photos. */
  photos?: { label: string; hint: string; max: number };
}

export const TIRE_POSITIONS = ['PL', 'PD', 'ZL', 'ZD', 'ZL spolja', 'ZL unutra', 'ZD unutra', 'ZD spolja', 'Rezerva'];

const F = (key: string, label: string, type: FieldDef['type'] = 'text', extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, type, attr: true, ...extra });

export const CATEGORIES: CategoryConfig[] = [
  {
    id: 'tires', label: 'Gume', singular: 'Guma', icon: CircleDot, color: '#334155', description: 'Spisak svih guma – komplet, pozicija i dubina šare', statuses: ['mounted', 'stored', 'stock', 'disposed'], assignTo: 'vehicle',
    fields: [F('brand', 'Proizvođač', 'text', { required: true }), F('dimension', 'Dimenzija', 'text', { required: true }), F('position', 'Pozicija', 'select', { options: TIRE_POSITIONS }), F('season', 'Sezona', 'select', { options: ['Letnja', 'Zimska', 'Celogodišnja'] }), F('treadDepth', 'Dubina šare', 'number', { suffix: 'mm' }), F('km', 'Pređeno', 'number', { suffix: 'km' })],
    columns: ['dimension', 'position', 'treadDepth'],
  },
  {
    id: 'tire_sets', label: 'Kompleti guma', singular: 'Komplet guma', icon: Disc3, color: '#475569', description: 'Setovi guma vezani za vozila – na vozilu je montiran najviše jedan komplet', statuses: ['mounted', 'stored'], assignTo: 'vehicle',
    fields: [F('season', 'Oznaka', 'select', { options: ['Letnji', 'Zimski', 'Celogodišnji'], required: true }), F('brand', 'Proizvođač'), F('dimension', 'Dimenzija'), F('rims', 'Felne', 'select', { options: ['Alu felne', 'Čelične felne', 'Bez felni'] }), F('storage', 'Lokacija skladištenja')],
    columns: ['season', 'dimension', 'storage'],
  },
  {
    id: 'toll_tags', label: 'TAG uređaji', singular: 'TAG uređaj', icon: BadgeCheck, color: '#0891b2', description: 'Elektronska naplata putarine', statuses: ['active', 'blocked', 'inactive'], hasValidity: true, validityLabel: 'Važi do', assignTo: 'vehicle',
    fields: [F('provider', 'Izdavač', 'select', { options: ['JP Putevi Srbije', 'HU-GO', 'DARS'] }), F('category', 'Kategorija vozila'), F('balance', 'Stanje', 'number'), F('currency', 'Valuta', 'select', { options: ['RSD', 'HUF', 'EUR'] })],
    columns: ['provider', 'balance'],
  },
  {
    id: 'fuel_cards', label: 'Gorivne kartice', singular: 'Gorivna kartica', icon: CreditCard, color: '#059669', description: 'Kartice za gorivo i mesečni limiti', statuses: ['active', 'blocked', 'inactive'], hasValidity: true, validityLabel: 'Važi do', assignTo: 'vehicle',
    fields: [F('provider', 'Izdavač', 'select', { options: ['NIS Petrol', 'OMV', 'MOL', 'Lukoil'] }), F('monthlyLimit', 'Mesečni limit', 'number', { suffix: 'RSD' }), F('pinHolder', 'Korisnik PIN-a'), F('currency', 'Valuta', 'select', { options: ['RSD', 'EUR'] })],
    columns: ['provider', 'monthlyLimit'],
  },
  {
    id: 'insurance', label: 'Osiguranje', singular: 'Polisa osiguranja', icon: ShieldCheck, color: '#2563eb', description: 'Obavezno osiguranje i kasko polise', statuses: ['active', 'expired'], hasValidity: true, validityLabel: 'Ističe', assignTo: 'vehicle',
    fields: [F('insurer', 'Osiguravač', 'select', { options: ['Dunav osiguranje', 'DDOR', 'Generali', 'Wiener Städtische', 'Triglav'], required: true }), F('type', 'Vrsta', 'select', { options: ['Obavezno (AO)', 'Kasko', 'Osiguranje tereta'] }), F('validFrom', 'Važi od', 'date'), F('premium', 'Premija', 'number', { suffix: 'RSD' })],
    columns: ['insurer', 'type'],
  },
  {
    id: 'service_records', label: 'Servisna istorija', singular: 'Servisni zapis', icon: Wrench, color: '#7c3aed', description: 'Izvršeni servisi i troškovi', statuses: ['completed'], assignTo: 'vehicle',
    fields: [F('date', 'Datum servisa', 'date', { required: true }), F('km', 'Kilometraža', 'number', { suffix: 'km' }), F('providerId', 'Servis', 'provider', { kinds: ['service', 'repair'] }), F('cost', 'Trošak', 'number', { suffix: 'RSD' })],
    columns: ['date', 'providerId', 'cost'],
  },
  {
    id: 'defects', label: 'Kvarovi vozila', singular: 'Kvar', icon: TriangleAlert, color: '#dc2626', description: 'Prijavljeni kvarovi i status popravke', statuses: ['open', 'in_repair', 'resolved'], assignTo: 'vehicle',
    photos: { label: 'Fotografije kvara / oštećenja', hint: 'Kod nezgode dodajte slike oštećenja na vozilu.', max: 8 },
    fields: [F('cause', 'Uzrok', 'select', { options: ['Kvar', 'Saobraćajna nezgoda', 'Oštećenje (parking, vandalizam)', 'Habanje'] }), F('severity', 'Ozbiljnost', 'select', { options: ['Nizak', 'Srednji', 'Visok'] }), F('reportedBy', 'Prijavio'), F('reportedAt', 'Datum prijave', 'date'), F('estimatedCost', 'Procena troška', 'number', { suffix: 'RSD' }), F('providerId', 'Servis / radionica', 'provider', { kinds: ['repair', 'service'] }), F('repairCost', 'Plaćeno za popravku', 'number', { suffix: 'RSD' }), F('repairedAt', 'Datum popravke', 'date')],
    columns: ['severity', 'reportedAt', 'providerId'],
  },
  {
    id: 'first_aid', label: 'Prva pomoć', singular: 'Komplet prve pomoći', icon: HeartPulse, color: '#e11d48', description: 'Kompleti prve pomoći i rok trajanja', statuses: ['active', 'expired'], hasValidity: true, validityLabel: 'Rok trajanja', assignTo: 'vehicle',
    fields: [F('standard', 'Standard'), F('manufacturer', 'Proizvođač')],
    columns: ['manufacturer'],
  },
  {
    id: 'fire_equipment', label: 'Protivpožarna oprema', singular: 'PP aparat', icon: FireExtinguisher, color: '#ea580c', description: 'PP aparati i periodični pregledi', statuses: ['active', 'expired'], hasValidity: true, validityLabel: 'Sledeći pregled', assignTo: 'vehicle',
    fields: [F('type', 'Tip aparata', 'select', { options: ['S-1 (prah)', 'S-2 (prah)', 'S-6 (prah)', 'CO2-2'] }), F('lastInspection', 'Poslednji pregled', 'date'), F('providerId', 'Servis', 'provider', { kinds: ['fire'] }), F('inspectionCost', 'Cena pregleda', 'number', { suffix: 'RSD' })],
    columns: ['type', 'lastInspection'],
  },
  {
    id: 'branding', label: 'Brendiranje', singular: 'Brendiranje', icon: Paintbrush, color: '#db2777', description: 'Folije, logotipi i oznake na vozilima', statuses: ['active', 'inactive'], assignTo: 'vehicle',
    photos: { label: 'Slika brendiranog vozila', hint: 'Prva slika aktivnog brendiranja koristi se kao slika vozila.', max: 4 },
    fields: [F('providerId', 'Izvođač', 'provider', { kinds: ['branding'] }), F('appliedAt', 'Datum postavljanja', 'date'), F('cost', 'Trošak', 'number', { suffix: 'RSD' })],
    columns: ['providerId', 'appliedAt'],
  },
  {
    id: 'rfid_cards', label: 'RFID kartice', singular: 'RFID kartica', icon: Nfc, color: '#0f2147', description: 'Kartice za identifikaciju vozača', statuses: ['active', 'stock', 'blocked'], assignTo: 'employee',
    fields: [F('format', 'Format'), F('issuedAt', 'Datum izdavanja', 'date')],
    columns: ['format', 'issuedAt'],
  },
];

export const CATEGORY_BY_ID = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<InventoryCategory, CategoryConfig>;

export const VEHICLES_CATEGORY = { id: 'vehicles', label: 'Vozila', icon: Car, color: '#2b7fff', description: 'Vozni park, specifikacije i profili vozila' };
export const GPS_CATEGORY = { id: 'gps', label: 'GPS uređaji', icon: Cpu, color: '#0f2147', description: 'Uređaji za praćenje i njihove dodele' };
export const HISTORY_ICON = FileClock;
