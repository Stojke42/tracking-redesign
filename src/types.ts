export type RoleKey = 'superadmin' | 'customer_admin' | 'fleet_admin' | 'fleet_manager' | 'driver' | 'gps_integrator';

export type Permission =
  | 'tracking.view'
  | 'routes.view'
  | 'reports.view'
  | 'dashboard.view'
  | 'groups.view'
  | 'groups.manage'
  | 'vehicles.edit'
  | 'vehicles.immobilize'
  | 'garage.view'
  | 'garage.manage'
  | 'geofences.view'
  | 'geofences.manage'
  | 'employees.view'
  | 'employees.manage'
  | 'privateLocations.view'
  | 'alerts.view'
  | 'alerts.manage'
  | 'autoreports.manage'
  | 'maintenance.view'
  | 'maintenance.manage'
  | 'customers.manage'
  | 'users.manage'
  | 'devices.view'
  | 'devices.manage'
  | 'telemetry.view'
  | 'settings.manage'
  | 'driver.portal'
  | 'technical.portal';

export interface Customer {
  id: string;
  name: string;
  address: string;
  city: string;
  country: string;
  contactPerson: string;
  email: string;
  phone: string;
  pib: string;
  status: 'active' | 'inactive';
  createdAt: string;
  plan: string;
}

export interface DemoUser {
  id: string;
  name: string;
  shortName: string;
  role: RoleKey;
  title: string;
  employeeId: string | null;
  customerIds: string[] | null;
  avatarColor: string;
  description: string;
  email: string;
  /** SHA-256 hex of the demo password */
  passwordHash: string;
}

/** Self-service changes a user makes on their own account (profile page). */
export interface AccountProfile {
  /** display name for accounts that are not linked to an employee */
  name?: string;
  phone?: string;
  passwordHash?: string;
  passwordChangedAt?: string;
  updatedAt?: string;
}

export interface Employee {
  id: string;
  customerId: string;
  firstName: string;
  lastName: string;
  role: RoleKey;
  groupIds: string[];
  position: string;
  email: string;
  phone: string;
  status: 'active' | 'inactive';
  rfidCardId: string | null;
  homeGeofenceId: string | null;
  extraPermissions: Permission[];
  licenseCategories: string[];
  hiredAt: string;
  address: string;
  birthDate: string;
  /** Working hours; events outside them (zone entries, trips) are marked. */
  workSchedule?: WorkSchedule | null;
}

export interface WorkSchedule {
  /** ISO weekdays: 1 = Monday … 7 = Sunday */
  days: number[];
  from: string;
  to: string;
}

export interface Group {
  id: string;
  customerId: string;
  name: string;
  color: string;
  description: string;
  /**
   * Per-user vehicle visibility inside the group: employeeId → ids of this group's vehicles the employee
   * does NOT see. Missing key = the employee sees every vehicle of the group (new vehicles included).
   */
  vehicleExclusions?: Record<string, string[]>;
}

export type VehicleType = 'car' | 'van' | 'truck' | 'bus' | 'other';

export interface Vehicle {
  id: string;
  customerId: string;
  /** Home group, in the owner company (customerId). */
  groupId: string;
  /**
   * Extra groups the vehicle is also shown in – of the same company or of another one
   * (e.g. a leased vehicle seen by both the leasing company and the lessee). Ownership stays with customerId.
   */
  sharedGroupIds?: string[];
  registration: string;
  name: string;
  type: VehicleType;
  make: string;
  model: string;
  year: number;
  vin: string;
  color: string;
  fuelType: string;
  tankCapacity: number;
  normative: number;
  odometer: number;
  defaultDriverId: string | null;
  status: 'active' | 'inactive';
  gpsDeviceId: string | null;
  speedLimit: number;
  engine: string;
  power: number;
  seats: number;
  maxLoadKg: number;
  registrationExpiry: string;
  notes: string;
  /** Immobilizer wired to the GPS device output DOUT1. */
  immobilizer?: boolean;
  /** Immobilizer armed (ignition blocked). */
  immobilizerActive?: boolean;
  /** Block requested while the vehicle was moving / not reachable: applied as soon as it stops. */
  immobilizerPending?: boolean;
  immobilizerChangedAt?: string | null;
  immobilizerChangedBy?: string | null;
}

export type DeviceStatus = 'online' | 'offline' | 'warning' | 'stock' | 'faulty';

export interface GpsDevice {
  id: string;
  customerId: string;
  model: string;
  imei: string;
  serial: string;
  firmware: string;
  vehicleId: string | null;
  simNumber: string;
  simOperator: string;
  installedAt: string | null;
  status: DeviceStatus;
  supports: string[];
  primary: boolean;
  notes: string;
}

export interface DriverIdentification {
  vehicleId: string;
  activeDriverId: string | null;
  method: 'rfid' | 'default';
  identifiedAt: string;
}

export type RouteType = 'business' | 'private' | 'unclassified';

export interface Route {
  id: string;
  vehicleId: string;
  customerId: string;
  groupId: string;
  driverId: string;
  start: string;
  end: string;
  startAddress: string;
  endAddress: string;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  startGeofenceId: string | null;
  endGeofenceId: string | null;
  distanceKm: number;
  durationMin: number;
  idleMin: number;
  maxSpeed: number;
  avgSpeed: number;
  fuelUsed: number;
  avgConsumption: number;
  normative: number;
  type: RouteType;
  eventCount: number;
  fuelStart: number;
  fuelEnd: number;
}

/** [tSecFromStart, lat, lng, speed, rpm, fuel, ignition] */
export type RoutePoint = [number, number, number, number, number, number, number];

export type EventType =
  | 'speeding'
  | 'rpm'
  | 'harsh_braking'
  | 'harsh_acceleration'
  | 'long_idle'
  | 'fuel_increase'
  | 'fuel_decrease'
  | 'geofence_entry'
  | 'geofence_exit'
  | 'toll_pass'
  | 'toll_mismatch'
  | 'fuel_mismatch';

export type Severity = 'low' | 'medium' | 'high';

export interface DrivingEvent {
  id: string;
  routeId: string;
  vehicleId: string;
  driverId: string;
  customerId: string;
  type: EventType;
  timestamp: string;
  lat: number;
  lng: number;
  severity: Severity;
  value: number;
  threshold: number;
  unit: string;
  description: string;
  pointIndex: number;
  geofenceId?: string;
  /** Derived events: the toll pass / fuel transaction they come from. */
  refId?: string;
}

/** A read of a TAG device at a toll station, as reported by the toll operator. */
export interface TollPass {
  id: string;
  tagId: string;
  tagNumber: string;
  provider: string;
  station: string;
  kind: 'entry' | 'exit';
  entryStation: string | null;
  distanceKm: number | null;
  timestamp: string;
  lat: number;
  lng: number;
  amount: number;
  currency: string;
  category: string;
}

/** A fuel card transaction (receipt), as delivered by the card issuer's API. */
export interface FuelTransaction {
  id: string;
  cardId: string;
  cardNumber: string;
  provider: string;
  vehicleId: string;
  customerId: string;
  timestamp: string;
  station: string;
  address: string;
  lat: number | null;
  lng: number | null;
  product: string;
  liters: number;
  pricePerLiter: number;
  amount: number;
  receiptNo: string;
}

export interface FuelEvent {
  id: string;
  vehicleId: string;
  customerId: string;
  routeId: string | null;
  timestamp: string;
  lat: number;
  lng: number;
  address: string;
  previousLevel: number;
  newLevel: number;
  difference: number;
  classification: 'refueling' | 'fuel_loss' | 'increase' | 'consumption';
}

export type GeofenceType = 'business' | 'private' | 'warehouse' | 'office' | 'customer' | 'restricted' | 'custom';

export interface Geofence {
  id: string;
  customerId: string;
  name: string;
  type: GeofenceType;
  polygon: [number, number][];
  employeeId: string | null;
  description: string;
  address: string;
  createdAt: string;
}

export type InventoryCategory =
  | 'tires'
  | 'tire_sets'
  | 'toll_tags'
  | 'fuel_cards'
  | 'insurance'
  | 'service_records'
  | 'defects'
  | 'first_aid'
  | 'fire_equipment'
  | 'branding'
  | 'rfid_cards';

export interface InventoryHistory {
  date: string;
  action: 'assigned' | 'unassigned' | 'created' | 'updated' | 'mounted' | 'demounted';
  vehicleId: string | null;
  note: string;
  user: string;
}

export interface InventoryItem {
  id: string;
  category: InventoryCategory;
  customerId: string;
  name: string;
  identifier: string;
  vehicleId: string | null;
  employeeId: string | null;
  status: string;
  validUntil: string | null;
  attributes: Record<string, string | number | null>;
  /** Tires only: the tire set (komplet) this tire belongs to. */
  setId?: string | null;
  /** Compressed JPEG data URLs (branding: photo of the branded vehicle; defects: damage photos). */
  photos?: string[];
  history: InventoryHistory[];
  createdAt: string;
}

export type ServiceKind = 'service' | 'repair' | 'tires' | 'fire' | 'branding' | 'other';

/** Service provider registry entry (šifarnik servisa): workshops, tire shops, inspection companies… */
export interface ServiceProvider {
  id: string;
  customerId: string;
  name: string;
  kinds: ServiceKind[];
  city: string;
  address: string;
  phone: string;
  email: string;
  contactPerson: string;
  taxId: string;
  notes: string;
  active: boolean;
  createdAt: string;
}

/** One tire change: which set comes off, which goes on, where and when. */
export interface TireChange {
  id: string;
  customerId: string;
  vehicleId: string;
  providerId: string | null;
  fromSetId: string | null;
  toSetId: string | null;
  scheduledAt: string | null;
  status: 'planned' | 'done' | 'cancelled';
  notifiedAt: string | null;
  notifiedEmployeeId: string | null;
  completedAt: string | null;
  completedBy: string | null;
  cost: number | null;
  notes: string;
  createdAt: string;
}

export type MaintenanceCategory =
  | 'service'
  | 'oil_change'
  | 'technical_inspection'
  | 'insurance'
  | 'tires'
  | 'first_aid'
  | 'fire_extinguisher'
  | 'toll_tag'
  | 'fuel_card'
  | 'other';

export interface MaintenanceTask {
  id: string;
  vehicleId: string;
  customerId: string;
  category: MaintenanceCategory;
  title: string;
  description: string;
  dueDate: string;
  dueMileage: number | null;
  assigneeId: string | null;
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'in_progress' | 'completed';
  recurrence: 'none' | 'monthly' | 'quarterly' | 'yearly' | 'mileage';
  completedAt: string | null;
  notify: { email: boolean; daysBefore: number; recipients: string[] };
  createdAt: string;
}

export type AlertCategory =
  | 'speeding'
  | 'rpm'
  | 'fuel'
  | 'geofence_entry'
  | 'geofence_exit'
  | 'inactivity'
  | 'device_offline'
  | 'maintenance'
  | 'insurance_expiration'
  | 'equipment_expiration';

export interface AlertRule {
  id: string;
  customerId: string;
  name: string;
  category: AlertCategory;
  enabled: boolean;
  vehicleIds: string[];
  groupIds: string[];
  thresholdMode: 'absolute' | 'percent';
  threshold: number | null;
  min: number | null;
  max: number | null;
  duration: number;
  severity: Severity;
  channels: ('email' | 'sms')[];
  recipients: string[];
  geofenceId?: string | null;
  /** Zone alarms: only when the driver is outside working hours. */
  outsideWorkHoursOnly?: boolean;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  customerId: string;
  timestamp: string;
  type: 'alert' | 'report' | 'maintenance' | 'system';
  category: string;
  ruleId: string | null;
  vehicleId: string | null;
  eventId?: string;
  severity: Severity;
  title: string;
  message: string;
  channel: 'email' | 'sms' | 'app';
  recipients: string[];
  status: 'delivered' | 'failed' | 'pending';
  read: boolean;
  /** In-app page the notification opens. */
  link?: string;
}

export type ReportDataset = 'routes' | 'events' | 'fuel' | 'maintenance';

export interface ReportTemplate {
  id: string;
  customerId: string;
  name: string;
  dataset: ReportDataset;
  columns: string[];
  groupBy: string;
  sortBy: string;
  sortDir: 'asc' | 'desc';
  vehicleIds: string[];
  groupIds: string[];
  period: 'today' | 'yesterday' | 'last7' | 'last30' | 'thisMonth';
  schedule: 'daily' | 'weekly' | 'monthly' | 'custom';
  scheduleTime: string;
  weekday: number;
  monthDay: number;
  customCron?: string;
  format: 'pdf' | 'xlsx' | 'csv';
  recipients: string[];
  enabled: boolean;
  lastRun: string | null;
  createdAt: string;
}

export type GeoClass = 'business' | 'private';

export interface ClassificationRule {
  id: string;
  customerId: string;
  from: GeoClass | 'any' | 'none';
  to: GeoClass | 'any' | 'none';
  result: RouteType;
  builtIn: boolean;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  userName: string;
  customerId: string | null;
  entityType: string;
  entityId: string;
  action: string;
}

export interface GazetteerEntry {
  id: string;
  label: string;
  lat: number;
  lng: number;
  kind: 'address' | 'city' | 'street';
}

export interface Database {
  customers: Customer[];
  employees: Employee[];
  groups: Group[];
  vehicles: Vehicle[];
  gpsDevices: GpsDevice[];
  driverIdentifications: DriverIdentification[];
  geofences: Geofence[];
  inventory: InventoryItem[];
  serviceProviders: ServiceProvider[];
  tireChanges: TireChange[];
  maintenance: MaintenanceTask[];
  alerts: AlertRule[];
  notifications: NotificationRecord[];
  reportTemplates: ReportTemplate[];
  classificationRules: ClassificationRule[];
  activityLog: ActivityLogEntry[];
  /** routeId → manual override of the route type */
  routeTypeOverrides: Record<string, RouteType>;
  /** userId → self-service account changes */
  accounts: Record<string, AccountProfile>;
  settings: AppSettings;
}

export interface AppSettings {
  platformName: string;
  defaultMapLayer: MapLayerKey;
  liveSimulation: boolean;
  simulationSpeed: number;
  alertSimulation: boolean;
  defaultSpeedLimit: number;
  idleThresholdMin: number;
  sessionTimeoutMin: number;
}

export type MapLayerKey = 'light' | 'streets' | 'dark' | 'satellite';

export interface VehicleLive {
  vehicleId: string;
  lat: number;
  lng: number;
  heading: number;
  speed: number;
  ignition: boolean;
  rpm: number;
  fuel: number;
  odometer: number;
  state: 'moving' | 'idle' | 'parked' | 'offline' | 'nogps';
  lastUpdate: number;
  parkedSince: number | null;
  extVoltage: number;
  battery: number;
  gsm: number;
  satellites: number;
  din: boolean[];
  dout: boolean[];
  trail: [number, number][];
}
