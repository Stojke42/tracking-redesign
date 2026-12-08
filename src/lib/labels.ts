import {
  AlertOctagon,
  ArrowDownCircle,
  ArrowUpCircle,
  Bus,
  Car,
  Clock,
  Droplet,
  Fuel,
  Gauge,
  LogIn,
  LogOut,
  Tractor,
  Truck,
  Zap,
  type LucideIcon,
  ReceiptText,
  ShieldAlert,
  TicketCheck,
} from 'lucide-react';
import type {
  AlertCategory,
  DeviceStatus,
  EventType,
  GeofenceType,
  InventoryCategory,
  MaintenanceCategory,
  RoleKey,
  RouteType,
  Severity,
  VehicleType,
} from '@/types';

/** Van icon (lucide has no van) — simple custom SVG component compatible with LucideIcon props */
import { createLucideIcon } from 'lucide-react';
export const Van = createLucideIcon('Van', [
  ['path', { d: 'M3 6h11l5 5h2v6h-2', key: 'a' }],
  ['path', { d: 'M3 6v11h2', key: 'b' }],
  ['path', { d: 'M9 17h6', key: 'c' }],
  ['circle', { cx: '7', cy: '17', r: '2', key: 'd' }],
  ['circle', { cx: '17', cy: '17', r: '2', key: 'e' }],
  ['path', { d: 'M14 6v5h5', key: 'f' }],
]);

export const ROLE_LABELS: Record<RoleKey, string> = {
  superadmin: 'SuperAdmin',
  customer_admin: 'Customer Admin',
  fleet_admin: 'Fleet Manager Admin',
  fleet_manager: 'Fleet Manager',
  driver: 'Vozač',
  gps_integrator: 'GPS Integrator',
};

export const ROLE_DESCRIPTIONS: Record<RoleKey, string> = {
  superadmin: 'Kompletna administracija platforme',
  customer_admin: 'Najviša administrativna uloga unutar klijenta',
  fleet_admin: 'Administracija dodeljenih grupa',
  fleet_manager: 'Operativno upravljanje flotom',
  driver: 'Pregled ličnih vožnji i dodeljenog vozila',
  gps_integrator: 'Tehnički pristup GPS uređajima',
};

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  car: 'Putničko vozilo',
  van: 'Dostavno vozilo',
  truck: 'Kamion',
  bus: 'Autobus / minibus',
  other: 'Radna mašina',
};

export const VEHICLE_TYPE_ICONS: Record<VehicleType, LucideIcon> = { car: Car, van: Van, truck: Truck, bus: Bus, other: Tractor };

export const EVENT_META: Record<EventType, { label: string; color: string; icon: LucideIcon }> = {
  speeding: { label: 'Prekoračenje brzine', color: '#ef4444', icon: Gauge },
  rpm: { label: 'Prekomerni obrtaji', color: '#f97316', icon: Zap },
  harsh_braking: { label: 'Naglo kočenje', color: '#dc2626', icon: AlertOctagon },
  harsh_acceleration: { label: 'Naglo ubrzanje', color: '#f59e0b', icon: ArrowUpCircle },
  long_idle: { label: 'Dug rad u leru', color: '#8b5cf6', icon: Clock },
  fuel_increase: { label: 'Sipanje goriva', color: '#10b981', icon: Fuel },
  fuel_decrease: { label: 'Istakanje goriva', color: '#be123c', icon: Droplet },
  fuel_mismatch: { label: 'Odstupanje od računa', color: '#d97706', icon: ReceiptText },
  geofence_entry: { label: 'Ulazak u zonu', color: '#2b7fff', icon: LogIn },
  geofence_exit: { label: 'Izlazak iz zone', color: '#0891b2', icon: LogOut },
  toll_pass: { label: 'Naplatna stanica (TAG)', color: '#0d9488', icon: TicketCheck },
  toll_mismatch: { label: 'TAG van rute vozila', color: '#9333ea', icon: ShieldAlert },
};

export const EVENT_TYPES = Object.keys(EVENT_META) as EventType[];

export const SEVERITY_LABELS: Record<Severity, string> = { low: 'Nizak', medium: 'Srednji', high: 'Visok' };
export const SEVERITY_TONE: Record<Severity, 'slate' | 'amber' | 'red'> = { low: 'slate', medium: 'amber', high: 'red' };

export const ROUTE_TYPE_LABELS: Record<RouteType, string> = { business: 'Poslovna', private: 'Privatna', unclassified: 'Neklasifikovana' };
export const ROUTE_TYPE_TONE: Record<RouteType, 'blue' | 'violet' | 'slate'> = { business: 'blue', private: 'violet', unclassified: 'slate' };

export const GEOFENCE_META: Record<GeofenceType, { label: string; color: string }> = {
  business: { label: 'Poslovna lokacija', color: '#2b7fff' },
  private: { label: 'Privatna lokacija', color: '#8b5cf6' },
  warehouse: { label: 'Magacin', color: '#f59e0b' },
  office: { label: 'Kancelarija', color: '#0f2147' },
  customer: { label: 'Lokacija kupca', color: '#10b981' },
  restricted: { label: 'Zabranjena zona', color: '#ef4444' },
  custom: { label: 'Prilagođena', color: '#64748b' },
};
export const GEOFENCE_TYPES = Object.keys(GEOFENCE_META) as GeofenceType[];

export const DEVICE_STATUS: Record<DeviceStatus, { label: string; tone: 'green' | 'red' | 'amber' | 'slate' }> = {
  online: { label: 'Online', tone: 'green' },
  offline: { label: 'Offline', tone: 'red' },
  warning: { label: 'Upozorenje', tone: 'amber' },
  stock: { label: 'Na lageru', tone: 'slate' },
  faulty: { label: 'U kvaru', tone: 'red' },
};

export const MAINTENANCE_CATEGORY_LABELS: Record<MaintenanceCategory, string> = {
  service: 'Servis',
  oil_change: 'Zamena ulja',
  technical_inspection: 'Tehnički pregled',
  insurance: 'Osiguranje',
  tires: 'Gume',
  first_aid: 'Prva pomoć',
  fire_extinguisher: 'PP aparat',
  toll_tag: 'Putarina (TAG)',
  fuel_card: 'Gorivna kartica',
  other: 'Ostalo',
};

export const PRIORITY_LABELS = { low: 'Nizak', medium: 'Srednji', high: 'Visok' } as const;
export const PRIORITY_TONE = { low: 'slate', medium: 'amber', high: 'red' } as const;
export const TASK_STATUS_LABELS = { open: 'Otvoren', in_progress: 'U toku', completed: 'Završen' } as const;
export const RECURRENCE_LABELS = { none: 'Bez ponavljanja', monthly: 'Mesečno', quarterly: 'Kvartalno', yearly: 'Godišnje', mileage: 'Po kilometraži' } as const;

export const ALERT_CATEGORY_META: Record<AlertCategory, { label: string; description: string; icon: LucideIcon }> = {
  speeding: { label: 'Prekoračenje brzine', description: 'Apsolutna brzina ili procenat iznad ograničenja', icon: Gauge },
  rpm: { label: 'Obrtaji motora', description: 'Minimalni / maksimalni RPM i trajanje', icon: Zap },
  fuel: { label: 'Promena nivoa goriva', description: 'Naglo povećanje ili pad goriva', icon: Fuel },
  geofence_entry: { label: 'Ulazak u zonu', description: 'Vozilo je ušlo u specijalnu lokaciju', icon: LogIn },
  geofence_exit: { label: 'Izlazak iz zone', description: 'Vozilo je napustilo specijalnu lokaciju', icon: LogOut },
  inactivity: { label: 'Neaktivnost vozila', description: 'Vozilo nije pokrenuto određeno vreme', icon: Clock },
  device_offline: { label: 'Uređaj ne komunicira', description: 'GPS uređaj nije poslao podatke', icon: AlertOctagon },
  maintenance: { label: 'Rok održavanja', description: 'Približava se rok servisa ili pregleda', icon: ArrowDownCircle },
  insurance_expiration: { label: 'Istek osiguranja', description: 'Polisa ističe za N dana', icon: AlertOctagon },
  equipment_expiration: { label: 'Istek opreme', description: 'Prva pomoć, PP aparat, TAG…', icon: AlertOctagon },
};

export const INVENTORY_CATEGORY_LABELS: Record<InventoryCategory, string> = {
  tires: 'Gume',
  tire_sets: 'Kompleti guma',
  toll_tags: 'TAG uređaji',
  fuel_cards: 'Gorivne kartice',
  insurance: 'Osiguranje',
  service_records: 'Servisna istorija',
  defects: 'Kvarovi vozila',
  first_aid: 'Prva pomoć',
  fire_equipment: 'Protivpožarna oprema',
  branding: 'Brendiranje',
  rfid_cards: 'RFID kartice',
};

export const INVENTORY_STATUS_LABELS: Record<string, { label: string; tone: 'green' | 'red' | 'amber' | 'slate' | 'blue' }> = {
  active: { label: 'Aktivno', tone: 'green' },
  mounted: { label: 'Montirano', tone: 'green' },
  stored: { label: 'Uskladišteno', tone: 'blue' },
  stock: { label: 'Na lageru', tone: 'slate' },
  disposed: { label: 'Otpisano', tone: 'red' },
  blocked: { label: 'Blokirano', tone: 'red' },
  completed: { label: 'Završeno', tone: 'green' },
  open: { label: 'Prijavljeno', tone: 'red' },
  in_repair: { label: 'U popravci', tone: 'amber' },
  resolved: { label: 'Rešeno', tone: 'green' },
  expired: { label: 'Isteklo', tone: 'red' },
  inactive: { label: 'Neaktivno', tone: 'slate' },
};

export const VEHICLE_STATE_META = {
  moving: { label: 'U pokretu', color: '#16a34a', tone: 'green' },
  idle: { label: 'Rad u leru', color: '#f59e0b', tone: 'amber' },
  parked: { label: 'Parkirano', color: '#3b82f6', tone: 'blue' },
  offline: { label: 'Nema komunikacije', color: '#94a3b8', tone: 'slate' },
  nogps: { label: 'Bez GPS uređaja', color: '#cbd5e1', tone: 'slate' },
} as const;
