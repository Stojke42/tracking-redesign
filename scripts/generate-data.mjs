// Deterministic seed-data generator for ST Fleet Solutions.
// Run: npm run generate-data  → writes JSON files into src/data/
// All timestamps are generated relative to BASE_DATE; the app shifts them to "today" at runtime.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const OUT = path.resolve(process.cwd(), 'src/data');
fs.mkdirSync(OUT, { recursive: true });

export const BASE_DATE = '2026-10-30'; // Friday
const BASE = new Date(`${BASE_DATE}T00:00:00`);
const DAYS = 8;

// ---------- PRNG ----------
let seed = 20261030;
function rnd() {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rint = (a, b) => Math.floor(a + rnd() * (b - a + 1));
const rfl = (a, b) => a + rnd() * (b - a);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
const iso = (d) => new Date(d).toISOString();
const dayAt = (dayOffset, h, m = 0) => { const d = new Date(BASE); d.setDate(d.getDate() + dayOffset); d.setHours(h, m, 0, 0); return d; };

function haversine(a, b) {
  const R = 6371; const toR = (x) => (x * Math.PI) / 180;
  const dLat = toR(b[0] - a[0]); const dLng = toR(b[1] - a[1]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a[0])) * Math.cos(toR(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
function pointInPolygon(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i]; const [yj, xj] = poly[j];
    if ((yi > p[0]) !== (yj > p[0]) && p[1] < ((xj - xi) * (p[0] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// ---------- Road network ----------
const N = {
  SU: [46.1003, 19.6658], SU_SEG: [46.0972, 19.6985], PALIC: [46.1013, 19.759], HORGOS: [46.1556, 19.9711], ROSZKE: [46.1880, 20.0370],
  SZEGED: [46.253, 20.1414], KISKUN: [46.712, 19.85], KECSKEMET: [46.9062, 19.6913], OCSA: [47.30, 19.23], BUDAPEST: [47.4979, 19.0402],
  ZEDNIK: [45.96, 19.65], BT: [45.8152, 19.6318], MALI_IDJOS: [45.707, 19.665], FEKETIC: [45.6567, 19.6967], SRBOBRAN: [45.548, 19.7959],
  ZMAJEVO: [45.45, 19.70], NS: [45.2671, 19.8335], BESKA: [45.13, 20.07], INDJIJA: [45.0482, 20.0817], PAZOVA: [44.985, 20.16],
  ZEMUN: [44.845, 20.40], BG: [44.8125, 20.4612], BAJMOK: [45.966, 19.423], SOMBOR: [45.7742, 19.1122], KULA: [45.6086, 19.5277],
  CRVENKA: [45.659, 19.456], KLJAJICEVO: [45.77, 19.27], CANTAVIR: [45.918, 19.766], SENTA: [45.927, 20.077], KANJIZA: [46.066, 20.057],
  ADA: [45.80, 20.13], BECEJ: [45.616, 20.048], TEMERIN: [45.408, 19.889], ZRENJANIN: [45.3816, 20.3906],
};
const NODE_LABEL = {
  SU: 'Subotica', SU_SEG: 'Subotica, Segedinski put', PALIC: 'Palić', HORGOS: 'Horgoš', ROSZKE: 'Röszke, granični prelaz', SZEGED: 'Szeged',
  KISKUN: 'Kiskunfélegyháza', KECSKEMET: 'Kecskemét', OCSA: 'Ócsa, M5', BUDAPEST: 'Budapest', ZEDNIK: 'Žednik', BT: 'Bačka Topola',
  MALI_IDJOS: 'Mali Iđoš', FEKETIC: 'Feketić', SRBOBRAN: 'Srbobran', ZMAJEVO: 'Zmajevo', NS: 'Novi Sad', BESKA: 'Beška', INDJIJA: 'Inđija',
  PAZOVA: 'Stara Pazova', ZEMUN: 'Zemun, Autoput', BG: 'Beograd', BAJMOK: 'Bajmok', SOMBOR: 'Sombor', KULA: 'Kula', CRVENKA: 'Crvenka',
  KLJAJICEVO: 'Kljajićevo', CANTAVIR: 'Čantavir', SENTA: 'Senta', KANJIZA: 'Kanjiža', ADA: 'Ada', BECEJ: 'Bečej', TEMERIN: 'Temerin', ZRENJANIN: 'Zrenjanin',
};
// [a, b, roadClass]  highway=130, state=80
const E = [
  ['SU', 'SU_SEG', 'city'], ['SU_SEG', 'PALIC', 'state'], ['PALIC', 'HORGOS', 'highway'], ['HORGOS', 'ROSZKE', 'highway'], ['ROSZKE', 'SZEGED', 'highway'],
  ['SZEGED', 'KISKUN', 'highway'], ['KISKUN', 'KECSKEMET', 'highway'], ['KECSKEMET', 'OCSA', 'highway'], ['OCSA', 'BUDAPEST', 'highway'],
  ['SU', 'ZEDNIK', 'highway'], ['ZEDNIK', 'BT', 'highway'], ['BT', 'MALI_IDJOS', 'highway'], ['MALI_IDJOS', 'FEKETIC', 'highway'], ['FEKETIC', 'SRBOBRAN', 'highway'],
  ['SRBOBRAN', 'ZMAJEVO', 'highway'], ['ZMAJEVO', 'NS', 'highway'], ['NS', 'BESKA', 'highway'], ['BESKA', 'INDJIJA', 'highway'], ['INDJIJA', 'PAZOVA', 'highway'],
  ['PAZOVA', 'ZEMUN', 'highway'], ['ZEMUN', 'BG', 'city'], ['SU', 'BAJMOK', 'state'], ['BAJMOK', 'SOMBOR', 'state'], ['FEKETIC', 'KULA', 'state'],
  ['KULA', 'CRVENKA', 'state'], ['CRVENKA', 'KLJAJICEVO', 'state'], ['KLJAJICEVO', 'SOMBOR', 'state'], ['BT', 'CANTAVIR', 'state'], ['CANTAVIR', 'SENTA', 'state'],
  ['SENTA', 'KANJIZA', 'state'], ['KANJIZA', 'HORGOS', 'state'], ['SENTA', 'ADA', 'state'], ['ADA', 'BECEJ', 'state'], ['BECEJ', 'TEMERIN', 'state'],
  ['TEMERIN', 'NS', 'state'], ['BECEJ', 'ZRENJANIN', 'state'], ['NS', 'ZRENJANIN', 'state'],
];
const adj = {};
for (const [a, b, c] of E) { (adj[a] ??= []).push([b, c]); (adj[b] ??= []).push([a, c]); }
function shortestPath(from, to) {
  const dist = { [from]: 0 }; const prev = {}; const q = new Set(Object.keys(N));
  while (q.size) {
    let u = null; for (const n of q) if (dist[n] !== undefined && (u === null || dist[n] < dist[u])) u = n;
    if (u === null || u === to) break; q.delete(u);
    for (const [v] of adj[u] || []) { const d = dist[u] + haversine(N[u], N[v]); if (dist[v] === undefined || d < dist[v]) { dist[v] = d; prev[v] = u; } }
  }
  const out = [to]; let c = to; while (c !== from) { c = prev[c]; if (!c) return [from, to]; out.unshift(c); }
  return out;
}
const edgeClass = (a, b) => (E.find((e) => (e[0] === a && e[1] === b) || (e[0] === b && e[1] === a)) || [0, 0, 'state'])[2];

// Curved road segment with deterministic bend + micro-wiggle
function densify(a, b, stepKm, cls, curveSeed) {
  const d = haversine(a, b); const n = Math.max(2, Math.ceil(d / stepKm));
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const perp = [-(b[1] - a[1]), b[0] - a[0]]; const pl = Math.hypot(perp[0], perp[1]) || 1;
  const bend = (Math.sin(curveSeed * 12.9898) * 0.5) * 0.12 * (cls === 'city' ? 0.2 : 1);
  const ctrl = [mid[0] + (perp[0] / pl) * bend * Math.hypot(b[0] - a[0], b[1] - a[1]), mid[1] + (perp[1] / pl) * bend * Math.hypot(b[0] - a[0], b[1] - a[1])];
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const lat = (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * ctrl[0] + t ** 2 * b[0];
    const lng = (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * ctrl[1] + t ** 2 * b[1];
    const w = i === 0 || i === n ? 0 : Math.sin(i * 1.7 + curveSeed) * 0.0009;
    pts.push({ p: [lat + w, lng + w * 0.6], cls });
  }
  return pts;
}
// Manhattan-like street path inside a city
function streetPath(a, b) {
  const pts = []; const corner = [a[0], b[1]];
  const segs = [[a, corner], [corner, b]];
  for (const [s, e] of segs) {
    const d = haversine(s, e); const n = Math.max(1, Math.ceil(d / 0.35));
    for (let i = 0; i <= n; i++) { const t = i / n; pts.push({ p: [s[0] + (e[0] - s[0]) * t, s[1] + (e[1] - s[1]) * t], cls: 'city' }); }
  }
  return pts;
}

// ---------- Places / gazetteer ----------
const P = {
  BT_OFFICE: { node: 'BT', p: [45.816, 19.6335], address: 'Bačka Topola, Glavna 12' },
  BT_SERVICE: { node: 'BT', p: [45.8045, 19.619], address: 'Bačka Topola, Industrijska zona bb' },
  BT_HOME_VUK: { node: 'BT', p: [45.8198, 19.6262], address: 'Bačka Topola, Nikole Tesle 7' },
  BT_HOME_LAJ: { node: 'BT', p: [45.8121, 19.6401], address: 'Bačka Topola, Svetozara Miletića 3' },
  BT_MARKET: { node: 'BT', p: [45.8139, 19.6288], address: 'Bačka Topola, Maršala Tita 45' },
  PALIC_WEEKEND: { node: 'PALIC', p: [46.1035, 19.77], address: 'Palić, Obala Lajoša Vermeša 21' },
  SU_WH: { node: 'SU_SEG', p: [46.0968, 19.705], address: 'Subotica, Segedinski put 88' },
  SU_CENTER: { node: 'SU', p: [46.1, 19.666], address: 'Subotica, Korzo 5' },
  SU_HOME_DJU: { node: 'SU', p: [46.0952, 19.659], address: 'Subotica, Matije Gupca 21' },
  SU_IND: { node: 'SU', p: [46.078, 19.65], address: 'Subotica, Industrijska zona Mačkovac' },
  SU_KELEBIJA: { node: 'SU', p: [46.1095, 19.642], address: 'Subotica, Put Jovana Mikića 60' },
  NS_CUST: { node: 'NS', p: [45.2555, 19.838], address: 'Novi Sad, Bulevar oslobođenja 102' },
  NS_FUT: { node: 'NS', p: [45.252, 19.826], address: 'Novi Sad, Futoška 45' },
  NS_IND: { node: 'NS', p: [45.278, 19.812], address: 'Novi Sad, Rumenački put 24' },
  BG_CUST: { node: 'BG', p: [44.817, 20.43], address: 'Beograd, Bulevar Mihajla Pupina 10' },
  BG_DUNAV: { node: 'ZEMUN', p: [44.832, 20.38], address: 'Beograd, Autoput za Zagreb 22' },
  BG_CENTER: { node: 'BG', p: [44.817, 20.458], address: 'Beograd, Knez Mihailova 20' },
  SO_SERVICE: { node: 'SOMBOR', p: [45.765, 19.125], address: 'Sombor, Apatinski put 15' },
  SO_HOME: { node: 'SOMBOR', p: [45.774, 19.116], address: 'Sombor, Venac Radomira Putnika 9' },
  SZ_DEPOT: { node: 'SZEGED', p: [46.268, 20.13], address: 'Szeged, Budapesti út 12' },
  SZ_CENTER: { node: 'SZEGED', p: [46.252, 20.148], address: 'Szeged, Kárász utca 8' },
  BP_WH: { node: 'BUDAPEST', p: [47.45, 19.105], address: 'Budapest, Soroksári út 158' },
  BP_CENTER: { node: 'BUDAPEST', p: [47.504, 19.062], address: 'Budapest, Andrássy út 30' },
  KE_CENTER: { node: 'KECSKEMET', p: [46.906, 19.695], address: 'Kecskemét, Rákóczi út 5' },
  ZR_CENTER: { node: 'ZRENJANIN', p: [45.381, 20.388], address: 'Zrenjanin, Kralja Aleksandra I 10' },
  SE_CENTER: { node: 'SENTA', p: [45.927, 20.077], address: 'Senta, Glavni trg 1' },
  KU_CENTER: { node: 'KULA', p: [45.609, 19.531], address: 'Kula, Maršala Tita 200' },
  BE_CENTER: { node: 'BECEJ', p: [45.616, 20.048], address: 'Bečej, Glavna 8' },
  IN_CENTER: { node: 'INDJIJA', p: [45.048, 20.082], address: 'Inđija, Kralja Petra I 4' },
};

// ---------- Customers ----------
const customers = [
  { id: 'c1', name: 'SAT-TRAKT d.o.o.', address: 'Glavna 12', city: 'Bačka Topola', country: 'Srbija', contactPerson: 'Viktor Stojanović', email: 'office@sat-trakt.rs', phone: '+381 24 715 400', pib: '100938214', status: 'active', createdAt: '2019-03-12T09:00:00.000Z', plan: 'Enterprise' },
  { id: 'c2', name: 'DunavTrans d.o.o.', address: 'Rumenački put 24', city: 'Novi Sad', country: 'Srbija', contactPerson: 'Dejan Radović', email: 'dispecer@dunavtrans.rs', phone: '+381 21 480 2200', pib: '107553901', status: 'active', createdAt: '2021-06-01T09:00:00.000Z', plan: 'Professional' },
  { id: 'c3', name: 'Pannon Logistik Kft.', address: 'Budapesti út 12', city: 'Szeged', country: 'Mađarska', contactPerson: 'Ferenc Tóth', email: 'info@pannonlogistik.hu', phone: '+36 62 555 120', pib: 'HU24581730', status: 'active', createdAt: '2022-02-15T09:00:00.000Z', plan: 'Professional' },
  { id: 'c4', name: 'AgroBačka Farm d.o.o.', address: 'Salašarska 4', city: 'Sombor', country: 'Srbija', contactPerson: 'Mirjana Đukić', email: 'kontakt@agrobacka.rs', phone: '+381 25 412 300', pib: '109221445', status: 'inactive', createdAt: '2023-09-20T09:00:00.000Z', plan: 'Basic' },
];

// ---------- Groups ----------
const groups = [
  { id: 'g1', customerId: 'c1', name: 'Monteri', color: '#2b7fff', description: 'Terenski monteri i instalacije GPS opreme', basePlace: 'BT_SERVICE' },
  { id: 'g2', customerId: 'c1', name: 'Komercijala', color: '#8b5cf6', description: 'Prodaja i rad sa klijentima', basePlace: 'BT_OFFICE' },
  { id: 'g3', customerId: 'c1', name: 'Logistika', color: '#f59e0b', description: 'Dostava i transport robe', basePlace: 'SU_WH' },
  { id: 'g4', customerId: 'c1', name: 'Servis', color: '#10b981', description: 'Servisna vozila i radne mašine', basePlace: 'BT_SERVICE' },
  { id: 'g5', customerId: 'c2', name: 'Međunarodni transport', color: '#ef4444', description: 'Kamioni za međunarodne ture', basePlace: 'NS_IND' },
  { id: 'g6', customerId: 'c2', name: 'Gradska distribucija', color: '#06b6d4', description: 'Distribucija Novi Sad – Beograd', basePlace: 'NS_IND' },
  { id: 'g7', customerId: 'c3', name: 'Szeged flota', color: '#ec4899', description: 'Regionalna flota Szeged', basePlace: 'SZ_DEPOT' },
  { id: 'g8', customerId: 'c3', name: 'Budapest flota', color: '#84cc16', description: 'Distribucija Budimpešta', basePlace: 'BP_WH' },
];

// ---------- Employees ----------
const E_ = (id, customerId, firstName, lastName, role, groupIds, position, extra = {}) => ({
  id, customerId, firstName, lastName, role, groupIds, position,
  email: `${firstName}.${lastName}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'dj') + (customerId === 'c1' ? '@sat-trakt.rs' : customerId === 'c2' ? '@dunavtrans.rs' : '@pannonlogistik.hu'),
  phone: customerId === 'c3' ? `+36 30 ${rint(100, 999)} ${rint(1000, 9999)}` : `+381 6${rint(0, 6)} ${rint(100, 999)} ${rint(1000, 9999)}`,
  status: 'active', rfidCardId: null, homeGeofenceId: null, extraPermissions: [], licenseCategories: ['B'],
  hiredAt: iso(new Date(2015 + rint(0, 9), rint(0, 11), rint(1, 28))), address: '', birthDate: iso(new Date(1970 + rint(0, 30), rint(0, 11), rint(1, 28))), ...extra,
});
const employees = [
  E_('e1', 'c1', 'Viktor', 'Stojanović', 'customer_admin', ['g1', 'g2', 'g3', 'g4'], 'Direktor flote', { address: 'Bačka Topola, Glavna 30' }),
  E_('e2', 'c1', 'Ištvan', 'Lajbi', 'fleet_admin', ['g1'], 'Rukovodilac montaže', { address: 'Bačka Topola, Svetozara Miletića 3', homeGeofenceId: 'gf6' }),
  E_('e3', 'c1', 'Đurica', 'Jovanović', 'fleet_manager', ['g1'], 'Dispečer flote', { address: 'Subotica, Matije Gupca 21', homeGeofenceId: 'gf7' }),
  E_('e4', 'c1', 'Milan', 'Vukelić', 'driver', ['g1'], 'Monter – vozač', { address: 'Bačka Topola, Nikole Tesle 7', homeGeofenceId: 'gf5', licenseCategories: ['B', 'C'] }),
  E_('e5', 'c1', 'Dragan', 'Petrović', 'driver', ['g1'], 'Monter', { address: 'Novi Sad, Futoška 45', homeGeofenceId: 'gf8' }),
  E_('e6', 'c1', 'Šandor', 'Kovač', 'driver', ['g2'], 'Komercijalista', { address: 'Sombor, Venac Radomira Putnika 9', homeGeofenceId: 'gf9' }),
  E_('e7', 'c1', 'Marko', 'Nikolić', 'driver', ['g1'], 'Monter', { address: 'Bačka Topola, Zmaj Jovina 14' }),
  E_('e8', 'c1', 'Zoran', 'Tomić', 'driver', ['g3'], 'Vozač kamiona', { address: 'Subotica, Bajnatska 8', licenseCategories: ['B', 'C', 'CE'] }),
  E_('e9', 'c1', 'Ivan', 'Horvat', 'driver', ['g3'], 'Vozač kamiona', { address: 'Subotica, Harambašićeva 3', licenseCategories: ['B', 'C', 'CE'] }),
  E_('e10', 'c1', 'Nemanja', 'Ilić', 'driver', ['g2'], 'Komercijalista', { address: 'Novi Sad, Bulevar Evrope 18' }),
  E_('e11', 'c1', 'Gabor', 'Sabo', 'driver', ['g3'], 'Dostavljač', { address: 'Subotica, Prvomajska 41', licenseCategories: ['B', 'C'] }),
  E_('e12', 'c1', 'Petar', 'Babić', 'driver', ['g4'], 'Serviser', { address: 'Bačka Topola, Školska 2' }),
  E_('e13', 'c1', 'Aleksandar', 'Mitrović', 'driver', ['g2'], 'Key account menadžer', { address: 'Beograd, Bulevar kralja Aleksandra 77' }),
  E_('e14', 'c1', 'Jelena', 'Pavlović', 'fleet_manager', ['g2', 'g3'], 'Menadžer logistike', { address: 'Subotica, Korzo 11', extraPermissions: ['vehicles.edit', 'maintenance.manage'] }),
  E_('e15', 'c1', 'Tamaš', 'Varga', 'driver', ['g4'], 'Rukovalac mašinom', { address: 'Bačka Topola, Partizanska 9', licenseCategories: ['B', 'C', 'F'] }),
  E_('e16', 'c2', 'Dejan', 'Radović', 'customer_admin', ['g5', 'g6'], 'Direktor transporta', { address: 'Novi Sad, Narodnog fronta 12' }),
  E_('e17', 'c2', 'Bojan', 'Lukić', 'driver', ['g5'], 'Vozač – međunarodni', { licenseCategories: ['B', 'C', 'CE'] }),
  E_('e18', 'c2', 'Stefan', 'Đorđević', 'driver', ['g5'], 'Vozač – međunarodni', { licenseCategories: ['B', 'C', 'CE'] }),
  E_('e19', 'c2', 'Miloš', 'Stanković', 'driver', ['g6'], 'Vozač dostave', { licenseCategories: ['B', 'C'] }),
  E_('e20', 'c2', 'Goran', 'Popović', 'driver', ['g6'], 'Vozač dostave', { licenseCategories: ['B', 'C', 'D'] }),
  E_('e21', 'c2', 'Vladimir', 'Kostić', 'fleet_manager', ['g5', 'g6'], 'Dispečer', {}),
  E_('e22', 'c3', 'Ferenc', 'Tóth', 'customer_admin', ['g7', 'g8'], 'Ügyvezető / Direktor', { address: 'Szeged, Tisza Lajos krt. 40' }),
  E_('e23', 'c3', 'Zoltán', 'Nagy', 'driver', ['g7'], 'Gépkocsivezető', { licenseCategories: ['B', 'C', 'CE'] }),
  E_('e24', 'c3', 'Péter', 'Kiss', 'driver', ['g8'], 'Gépkocsivezető', { licenseCategories: ['B', 'C'] }),
  E_('e25', 'c3', 'Attila', 'Molnár', 'driver', ['g7', 'g8'], 'Gépkocsivezető', { licenseCategories: ['B', 'C'] }),
];

// ---------- Platform users ----------
const users = [
  { id: 'u1', name: 'Nikola Simić', shortName: 'Nikola', role: 'superadmin', title: 'SuperAdmin platforme', employeeId: null, customerIds: null, avatarColor: '#0f2147', description: 'Kompletna administracija platforme i svih klijenata.' },
  { id: 'u2', name: 'Viktor Stojanović', shortName: 'Viktor', role: 'customer_admin', title: 'Fleet Manager Customer Admin', employeeId: 'e1', customerIds: ['c1'], avatarColor: '#2b7fff', description: 'Administrator klijenta SAT-TRAKT – vidi sve grupe i vozila.' },
  { id: 'u3', name: 'Ištvan Lajbi', shortName: 'Lajbi', role: 'fleet_admin', title: 'Fleet Manager Admin', employeeId: 'e2', customerIds: ['c1'], avatarColor: '#8b5cf6', description: 'Administrator grupe SAT-TRAKT / Monteri.' },
  { id: 'u4', name: 'Đurica Jovanović', shortName: 'Djurica', role: 'fleet_manager', title: 'Fleet Manager', employeeId: 'e3', customerIds: ['c1'], avatarColor: '#10b981', description: 'Operativno praćenje grupe Monteri.' },
  { id: 'u5', name: 'Milan Vukelić', shortName: 'Vukelic', role: 'driver', title: 'Vozač', employeeId: 'e4', customerIds: ['c1'], avatarColor: '#f59e0b', description: 'Vozač dodeljen vozilu BT-048-AA.' },
  { id: 'u6', name: 'Robert Pudelka', shortName: 'Pudelka', role: 'gps_integrator', title: 'GPS Integrator', employeeId: null, customerIds: ['c1', 'c2'], avatarColor: '#ef4444', description: 'Ugradnja, konfiguracija i testiranje GPS uređaja.' },
];

// Demo login credentials (password stored only as SHA-256 in users.json; plain text goes to KORISNICKI-NALOZI.md)
const CREDENTIALS = {
  u1: { email: 'nikola.simic@stfleetsolutions.rs', password: 'Nikola#2026' },
  u2: { email: 'viktor.stojanovic@sat-trakt.rs', password: 'Viktor#2026' },
  u3: { email: 'istvan.lajbi@sat-trakt.rs', password: 'Lajbi#2026' },
  u4: { email: 'djurica.jovanovic@sat-trakt.rs', password: 'Djurica#2026' },
  u5: { email: 'milan.vukelic@sat-trakt.rs', password: 'Vukelic#2026' },
  u6: { email: 'robert.pudelka@stfleetsolutions.rs', password: 'Pudelka#2026' },
};
const sha256 = (v) => crypto.createHash('sha256').update(v, 'utf8').digest('hex');
for (const u of users) {
  u.email = CREDENTIALS[u.id].email;
  u.passwordHash = sha256(CREDENTIALS[u.id].password);
}

// ---------- Vehicles ----------
const V = (id, customerId, groupId, registration, type, make, model, year, tank, normative, defaultDriverId, hasGps = true, extra = {}) => ({
  id, customerId, groupId, registration, name: `${make} ${model}`, type, make, model, year,
  vin: `${['VF1', 'WVW', 'TMB', 'ZFA', 'WDB', 'YV2', 'XLR', 'VF3', 'WMA', 'KMH', 'UU1', 'SB1'][rint(0, 11)]}${Array.from({ length: 14 }, () => '0123456789ABCDEFGHJKLMNPRSTUVWXYZ'[rint(0, 32)]).join('')}`,
  color: pick(['Bela', 'Srebrna', 'Siva', 'Crna', 'Plava', 'Crvena']), fuelType: type === 'car' && rnd() > 0.6 ? 'Benzin' : 'Dizel',
  tankCapacity: tank, normative, odometer: rint(type === 'truck' ? 180000 : 25000, type === 'truck' ? 780000 : 260000),
  defaultDriverId, status: hasGps ? 'active' : 'active', gpsDeviceId: null, hasGpsPlanned: hasGps, speedLimit: type === 'truck' || type === 'bus' ? 90 : 130,
  engine: '', power: 0, seats: type === 'bus' ? 16 : type === 'truck' ? 2 : 5, maxLoadKg: type === 'truck' ? rint(8000, 24000) : type === 'van' ? rint(600, 1400) : 450,
  registrationExpiry: '', notes: '', ...extra,
});
const vehicles = [
  V('v1', 'c1', 'g1', 'BT-048-AA', 'van', 'Fiat', 'Doblo Cargo', 2021, 60, 7.2, 'e4'),
  V('v2', 'c1', 'g1', 'SU-125-BB', 'van', 'Renault', 'Kangoo', 2020, 54, 6.8, 'e7'),
  V('v3', 'c1', 'g1', 'NS-456-CC', 'car', 'Škoda', 'Octavia Combi', 2022, 50, 5.6, 'e5'),
  V('v4', 'c1', 'g1', 'BT-112-AB', 'van', 'Volkswagen', 'Caddy', 2019, 55, 6.9, 'e7'),
  V('v5', 'c1', 'g1', 'BT-215-AC', 'van', 'Citroën', 'Berlingo', 2023, 50, 6.1, 'e2'),
  V('v6', 'c1', 'g1', 'SU-318-BD', 'car', 'Dacia', 'Duster', 2021, 50, 6.4, 'e3'),
  V('v7', 'c1', 'g1', 'BT-077-AE', 'van', 'Peugeot', 'Partner', 2017, 53, 7.0, 'e7', false),
  V('v8', 'c1', 'g2', 'BG-789-DD', 'car', 'Škoda', 'Superb', 2023, 66, 6.2, 'e13'),
  V('v9', 'c1', 'g2', 'BG-123-EE', 'car', 'Volkswagen', 'Passat', 2021, 66, 6.0, 'e10'),
  V('v10', 'c1', 'g2', 'SU-501-BF', 'car', 'Toyota', 'Corolla Hybrid', 2022, 43, 4.6, 'e14'),
  V('v11', 'c1', 'g2', 'NS-622-CG', 'car', 'Opel', 'Astra', 2020, 52, 5.9, 'e6'),
  V('v12', 'c1', 'g2', 'BT-930-AH', 'car', 'Hyundai', 'Tucson', 2024, 54, 6.8, 'e1', false),
  V('v13', 'c1', 'g3', 'SU-999-FF', 'truck', 'MAN', 'TGL 12.250', 2019, 200, 19.5, 'e8'),
  V('v14', 'c1', 'g3', 'NS-111-GG', 'truck', 'Mercedes-Benz', 'Actros 1845', 2020, 400, 29.0, 'e9'),
  V('v15', 'c1', 'g3', 'SU-742-BJ', 'truck', 'Iveco', 'Eurocargo 120E', 2018, 210, 20.5, 'e11'),
  V('v16', 'c1', 'g3', 'BT-563-AK', 'van', 'Mercedes-Benz', 'Sprinter 316', 2021, 75, 10.4, 'e11'),
  V('v17', 'c1', 'g3', 'SO-204-LM', 'truck', 'Volvo', 'FH 460', 2021, 480, 30.5, 'e8'),
  V('v18', 'c1', 'g3', 'NS-845-CK', 'van', 'Ford', 'Transit Custom', 2022, 70, 8.9, 'e9'),
  V('v19', 'c1', 'g4', 'BT-301-AN', 'car', 'Volkswagen', 'Golf 8', 2022, 50, 5.4, 'e12'),
  V('v20', 'c1', 'g4', 'BT-402-AP', 'other', 'JCB', '3CX Kombinirka', 2018, 160, 9.0, 'e15'),
  V('v21', 'c1', 'g4', 'SU-603-BR', 'bus', 'Mercedes-Benz', 'Sprinter Tourer', 2020, 75, 11.2, 'e12'),
  V('v22', 'c1', 'g4', 'BT-704-AR', 'car', 'Škoda', 'Fabia', 2016, 45, 5.8, 'e12', false),
  V('v23', 'c2', 'g5', 'NS-201-DT', 'truck', 'Scania', 'R 450', 2021, 600, 31.0, 'e17'),
  V('v24', 'c2', 'g5', 'NS-202-DT', 'truck', 'DAF', 'XF 480', 2022, 580, 30.0, 'e18'),
  V('v25', 'c2', 'g5', 'NS-203-DT', 'truck', 'Volvo', 'FH 500', 2020, 600, 31.5, 'e17'),
  V('v26', 'c2', 'g5', 'NS-204-DT', 'truck', 'Mercedes-Benz', 'Actros 1848', 2023, 560, 28.5, 'e18'),
  V('v27', 'c2', 'g5', 'NS-205-DT', 'truck', 'Renault', 'T 480', 2017, 500, 32.0, 'e17', false),
  V('v28', 'c2', 'g6', 'NS-310-DT', 'van', 'Iveco', 'Daily 35S', 2021, 90, 10.8, 'e19'),
  V('v29', 'c2', 'g6', 'NS-311-DT', 'van', 'Fiat', 'Ducato', 2022, 90, 10.2, 'e20'),
  V('v30', 'c2', 'g6', 'NS-312-DT', 'van', 'Renault', 'Master', 2020, 80, 10.6, 'e19'),
  V('v31', 'c2', 'g6', 'NS-313-DT', 'bus', 'Mercedes-Benz', 'Tourismo', 2019, 450, 27.0, 'e20'),
  V('v32', 'c2', 'g6', 'BG-314-DT', 'truck', 'MAN', 'TGM 18.290', 2020, 300, 22.0, 'e21'),
  V('v33', 'c3', 'g7', 'AEB-412', 'truck', 'Scania', 'G 410', 2021, 500, 29.5, 'e23'),
  V('v34', 'c3', 'g7', 'SZE-118', 'van', 'Volkswagen', 'Crafter', 2022, 75, 9.8, 'e25'),
  V('v35', 'c3', 'g7', 'RKN-205', 'car', 'Suzuki', 'Vitara', 2023, 47, 5.9, 'e22'),
  V('v36', 'c3', 'g7', 'PLK-731', 'van', 'Ford', 'Transit', 2018, 80, 10.1, 'e25', false),
  V('v37', 'c3', 'g8', 'MLA-339', 'truck', 'DAF', 'CF 450', 2020, 430, 28.0, 'e24'),
  V('v38', 'c3', 'g8', 'BDP-904', 'van', 'Mercedes-Benz', 'Vito', 2021, 70, 8.4, 'e24'),
  V('v39', 'c3', 'g8', 'TKA-556', 'van', 'Opel', 'Movano', 2019, 80, 10.3, 'e25'),
  V('v40', 'c3', 'g8', 'NHE-628', 'bus', 'Iveco', 'Crossway', 2018, 300, 26.0, 'e24'),
];
for (const v of vehicles) {
  v.engine = v.type === 'truck' ? `${rint(10, 13)}.${rint(0, 9)}L ${rint(400, 500)} KS` : v.type === 'bus' ? '7.7L 320 KS' : `${pick(['1.5', '1.6', '2.0'])} ${v.fuelType === 'Dizel' ? 'TDI' : 'TSI'}`;
  v.power = v.type === 'truck' ? rint(290, 360) : v.type === 'bus' ? rint(150, 240) : rint(70, 140);
  v.registrationExpiry = iso(dayAt(rint(-10, 330), 0));
}

// ---------- GPS devices ----------
const MODELS = {
  'Teltonika FMB920': { supports: ['coords', 'speed', 'ignition', 'extVoltage', 'battery', 'gsm', 'satellites', 'odometer', 'din', 'dout'], fw: '03.28.07.Rev.00' },
  'Teltonika FMC130': { supports: ['coords', 'speed', 'ignition', 'extVoltage', 'battery', 'gsm', 'satellites', 'odometer', 'din', 'dout', 'rpm', 'fuel'], fw: '03.29.01.Rev.02' },
  'Teltonika FMC650': { supports: ['coords', 'speed', 'ignition', 'extVoltage', 'battery', 'gsm', 'satellites', 'odometer', 'din', 'dout', 'rpm', 'fuel'], fw: '03.30.00.Rev.04' },
  'Ruptela FM-Eco4+': { supports: ['coords', 'speed', 'ignition', 'extVoltage', 'battery', 'gsm', 'satellites', 'odometer', 'din', 'dout', 'fuel'], fw: '00.02.71.43' },
  'Queclink GV300': { supports: ['coords', 'speed', 'ignition', 'extVoltage', 'battery', 'gsm', 'satellites', 'din', 'dout'], fw: 'R02A09V12' },
};
const gpsDevices = [];
let devN = 1;
for (const v of vehicles) {
  if (!v.hasGpsPlanned) continue;
  const model = v.type === 'truck' || v.type === 'bus' ? 'Teltonika FMC650' : v.customerId === 'c3' ? pick(['Ruptela FM-Eco4+', 'Queclink GV300']) : pick(['Teltonika FMB920', 'Teltonika FMC130', 'Teltonika FMC130']);
  const id = `d${devN++}`;
  gpsDevices.push({
    id, customerId: v.customerId, model, imei: `35${String(rint(1000000, 9999999))}${String(rint(100000, 999999))}`.slice(0, 15), serial: `SN${rint(10000000, 99999999)}`,
    firmware: MODELS[model].fw, vehicleId: v.id, simNumber: `+381 6${rint(0, 6)} ${rint(1000000, 9999999)}`, simOperator: v.customerId === 'c3' ? 'Yettel HU' : pick(['mts', 'Yettel', 'A1']),
    installedAt: iso(dayAt(-rint(60, 900), 10)), status: 'online', supports: MODELS[model].supports, primary: true, notes: '',
  });
  v.gpsDeviceId = id;
}
// a few offline / warning
gpsDevices.find((d) => d.vehicleId === 'v20').status = 'offline';
gpsDevices.find((d) => d.vehicleId === 'v31').status = 'warning';
gpsDevices.find((d) => d.vehicleId === 'v39').status = 'offline';
// stock devices (unassigned)
for (const [cid, model] of [['c1', 'Teltonika FMC130'], ['c1', 'Teltonika FMB920'], ['c2', 'Teltonika FMC650']]) {
  gpsDevices.push({ id: `d${devN++}`, customerId: cid, model, imei: `35${String(rint(1000000, 9999999))}${String(rint(100000, 999999))}`.slice(0, 15), serial: `SN${rint(10000000, 99999999)}`,
    firmware: MODELS[model].fw, vehicleId: null, simNumber: `+381 6${rint(0, 6)} ${rint(1000000, 9999999)}`, simOperator: 'mts', installedAt: null, status: 'stock', supports: MODELS[model].supports, primary: true, notes: 'Na lageru – spreman za ugradnju' });
}
for (const v of vehicles) delete v.hasGpsPlanned;

// ---------- Geofences ----------
function hexAround(c, rKm, sides = 7, rot = 0) {
  const out = [];
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * Math.PI * 2; const r = rKm * (0.85 + 0.3 * Math.abs(Math.sin(i * 2.3 + rot)));
    out.push([round(c[0] + (r / 111) * Math.sin(a), 5), round(c[1] + (r / (111 * Math.cos((c[0] * Math.PI) / 180))) * Math.cos(a), 5)]);
  }
  return out;
}
const G = (id, customerId, name, type, placeKey, rKm, employeeId = null, description = '') => ({ id, customerId, name, type, polygon: hexAround(P[placeKey].p, rKm, 7, id.length + rKm), employeeId, description, address: P[placeKey].address, createdAt: iso(dayAt(-rint(30, 400), 9)) });
const geofences = [
  G('gf1', 'c1', 'SAT-TRAKT sedište', 'office', 'BT_OFFICE', 0.18, null, 'Centralna kancelarija i parking'),
  G('gf2', 'c1', 'Servisni centar Bačka Topola', 'warehouse', 'BT_SERVICE', 0.3, null, 'Radionica i magacin opreme'),
  G('gf3', 'c1', 'Magacin Subotica', 'warehouse', 'SU_WH', 0.35, null, 'Logistički centar – Segedinski put'),
  G('gf4', 'c1', 'Kupac – Agrovojvodina Novi Sad', 'customer', 'NS_CUST', 0.25, null, 'Ključni kupac, redovne isporuke'),
  G('gf5', 'c1', 'Kuća – M. Vukelić', 'private', 'BT_HOME_VUK', 0.09, 'e4', 'Privatna lokacija zaposlenog'),
  G('gf6', 'c1', 'Kuća – I. Lajbi', 'private', 'BT_HOME_LAJ', 0.09, 'e2', 'Privatna lokacija zaposlenog'),
  G('gf7', 'c1', 'Kuća – Đ. Jovanović', 'private', 'SU_HOME_DJU', 0.09, 'e3', 'Privatna lokacija zaposlenog'),
  G('gf8', 'c1', 'Kuća – D. Petrović', 'private', 'NS_FUT', 0.09, 'e5', 'Privatna lokacija zaposlenog'),
  G('gf9', 'c1', 'Kuća – Š. Kovač', 'private', 'SO_HOME', 0.09, 'e6', 'Privatna lokacija zaposlenog'),
  G('gf10', 'c1', 'Vikendica Palić – M. Vukelić', 'private', 'PALIC_WEEKEND', 0.12, 'e4', 'Sekundarna privatna lokacija'),
  G('gf11', 'c1', 'Kupac – TehnoMarket Beograd', 'customer', 'BG_CUST', 0.25, null, 'Distributivni centar kupca'),
  G('gf12', 'c1', 'Servis partner Sombor', 'business', 'SO_SERVICE', 0.2, null, 'Ovlašćeni servis'),
  G('gf13', 'c1', 'Zabranjena zona – Mačkovac', 'restricted', 'SU_IND', 0.4, null, 'Zabranjeno zadržavanje službenih vozila'),
  G('gf14', 'c2', 'DunavTrans baza Novi Sad', 'warehouse', 'NS_IND', 0.35, null, 'Glavna baza i parking kamiona'),
  G('gf15', 'c2', 'DunavTrans kancelarija Beograd', 'office', 'BG_DUNAV', 0.25, null, 'Regionalna kancelarija'),
  G('gf16', 'c3', 'Pannon depo Szeged', 'warehouse', 'SZ_DEPOT', 0.35, null, 'Központi telephely'),
  G('gf17', 'c3', 'Pannon magacin Budimpešta', 'warehouse', 'BP_WH', 0.35, null, 'Raktár Soroksár'),
];
// Patch the polygon of gf13 to sit at the industrial zone exactly (rotate seed differs) — already fine.

const geoClass = (t) => (['business', 'office', 'warehouse', 'customer'].includes(t) ? 'business' : t === 'private' ? 'private' : null);
function geofenceAt(p, customerId) { return geofences.find((g) => g.customerId === customerId && pointInPolygon(p, g.polygon)) || null; }

// ---------- Routes ----------
const routes = []; const routePoints = {}; const drivingEvents = []; const fuelEvents = [];
const custEmployees = (cid) => employees.filter((e) => e.customerId === cid);
const destinations = {
  g1: ['SU_CENTER', 'SU_KELEBIJA', 'NS_CUST', 'SO_SERVICE', 'KU_CENTER', 'SE_CENTER', 'BE_CENTER', 'BT_OFFICE', 'SU_WH', 'BT_MARKET'],
  g2: ['NS_CUST', 'BG_CUST', 'SU_CENTER', 'ZR_CENTER', 'SZ_CENTER', 'SO_SERVICE', 'BE_CENTER'],
  g3: ['NS_CUST', 'BG_CUST', 'BT_SERVICE', 'SZ_CENTER', 'SE_CENTER', 'SO_SERVICE', 'KU_CENTER'],
  g4: ['BT_OFFICE', 'BT_MARKET', 'SU_CENTER', 'KU_CENTER', 'SU_IND'],
  g5: ['BG_DUNAV', 'BP_WH', 'SZ_DEPOT', 'IN_CENTER', 'SU_WH'],
  g6: ['BG_CENTER', 'BG_DUNAV', 'IN_CENTER', 'ZR_CENTER', 'NS_CUST', 'BE_CENTER'],
  g7: ['KE_CENTER', 'SZ_CENTER', 'SU_CENTER', 'BP_CENTER', 'SU_WH'],
  g8: ['BP_CENTER', 'KE_CENTER', 'SZ_DEPOT', 'BP_WH'],
};
const homeOf = { v1: 'BT_HOME_VUK', v3: 'NS_FUT', v6: 'SU_HOME_DJU', v11: 'SO_HOME', v5: 'BT_HOME_LAJ' };

function buildPath(fromKey, toKey) {
  const A = P[fromKey]; const B = P[toKey];
  const pts = [];
  if (A.node === B.node) {
    const via = [(A.p[0] + B.p[0]) / 2 + rfl(-0.006, 0.006), (A.p[1] + B.p[1]) / 2 + rfl(-0.008, 0.008)];
    pts.push(...streetPath(A.p, via), ...streetPath(via, B.p).slice(1));
    return pts;
  }
  pts.push(...streetPath(A.p, N[A.node]));
  const nodes = shortestPath(A.node, B.node);
  for (let i = 0; i < nodes.length - 1; i++) {
    const cls = edgeClass(nodes[i], nodes[i + 1]);
    const d = densify(N[nodes[i]], N[nodes[i + 1]], cls === 'highway' ? 2.4 : 1.6, cls, i + nodes[i].length * 3.1 + nodes[i + 1].length);
    pts.push(...d.slice(1));
  }
  pts.push(...streetPath(N[B.node], B.p).slice(1));
  return pts;
}

const fuelLevel = {}; for (const v of vehicles) fuelLevel[v.id] = round(v.tankCapacity * rfl(0.45, 0.9));
let routeN = 1; let evN = 1; let fuelN = 1;
const EV_DEFAULT_LIMIT = { city: 50, state: 80, highway: 130 };

function makeRoute(v, driverId, fromKey, toKey, startTime) {
  const path = buildPath(fromKey, toKey);
  const isHeavy = v.type === 'truck' || v.type === 'bus';
  const pts = []; let t = 0; let dist = 0; let maxSpeed = 0; let idleSec = 0;
  const fuelStart = fuelLevel[v.id];
  // initial idle
  const idleStart = rnd() < 0.12 ? rint(420, 900) : rint(30, 120);
  pts.push([0, path[0].p[0], path[0].p[1], 0, 800, fuelStart, 1]);
  t += idleStart; idleSec += idleStart;
  const total = path.reduce((s, x, i) => (i ? s + haversine(path[i - 1].p, x.p) : 0), 0);
  const consumption = v.normative * rfl(0.86, 1.22);
  const fuelTotal = (total * consumption) / 100;
  const speedingRoute = rnd() < 0.22;
  for (let i = 1; i < path.length; i++) {
    const seg = haversine(path[i - 1].p, path[i].p); dist += seg;
    const cls = path[i].cls;
    let target = cls === 'highway' ? (isHeavy ? rfl(78, 89) : rfl(105, 128)) : cls === 'state' ? (isHeavy ? rfl(62, 78) : rfl(70, 88)) : rfl(28, 48);
    if (speedingRoute && rnd() < 0.09) target *= rfl(1.18, 1.36);
    if (i < 3 || i > path.length - 3) target = Math.min(target, rfl(18, 35));
    const speed = Math.max(8, target);
    t += Math.max(8, Math.round((seg / speed) * 3600));
    if (cls === 'city' && rnd() < 0.08) { const stop = rint(20, 90); t += stop; idleSec += stop; }
    maxSpeed = Math.max(maxSpeed, speed);
    const rpm = Math.round((isHeavy ? 850 : 950) + speed * (isHeavy ? 10 : 14) + rfl(-120, 160) + (rnd() < 0.012 ? rint(1300, 1900) : 0));
    const fuel = round(fuelStart - (fuelTotal * dist) / total, 1);
    pts.push([t, round(path[i].p[0], 5), round(path[i].p[1], 5), Math.round(speed), rpm, fuel, 1, cls]);
  }
  const last = pts[pts.length - 1];
  t += 40; pts.push([t, last[1], last[2], 0, 0, last[5], 0, 'city']);
  const id = `r${routeN++}`;
  const startGf = geofenceAt(P[fromKey].p, v.customerId); const endGf = geofenceAt(P[toKey].p, v.customerId);
  const sc = startGf ? geoClass(startGf.type) : null; const ec = endGf ? geoClass(endGf.type) : null;
  const routeType = sc && ec && sc === ec ? sc : 'unclassified';
  const durationMin = Math.round(t / 60);
  const fuelUsed = round(fuelTotal, 1);
  const avgCons = round((fuelUsed / Math.max(dist, 0.1)) * 100, 1);
  const end = new Date(startTime.getTime() + t * 1000);
  // events
  const evs = [];
  const pushEv = (type, idx, severity, value, threshold, unit, description) => {
    const p = pts[idx];
    evs.push({ id: `ev${evN++}`, routeId: id, vehicleId: v.id, driverId, customerId: v.customerId, type, timestamp: iso(startTime.getTime() + p[0] * 1000), lat: p[1], lng: p[2], severity, value, threshold, unit, description, pointIndex: idx });
  };
  if (idleStart > 400) pushEv('long_idle', 0, 'low', Math.round(idleStart / 60), 5, 'min', `Dugo zadržavanje u leru: ${Math.round(idleStart / 60)} min. Dozvoljeno: 5 min.`);
  let inSpeeding = false;
  for (let i = 1; i < pts.length - 1; i++) {
    const [, , , sp, rpm, , , cls] = pts[i];
    const limit = Math.min(EV_DEFAULT_LIMIT[cls] || 80, isHeavy ? 90 : 130);
    if (sp > limit + 8) {
      if (!inSpeeding) {
        const over = sp - limit;
        pushEv('speeding', i, over > 25 ? 'high' : over > 15 ? 'medium' : 'low', sp, limit, 'km/h', `Prekoračenje brzine za ${over} km/h. Stvarna brzina: ${sp} km/h. Ograničenje: ${limit} km/h.`);
        inSpeeding = true;
      }
    } else inSpeeding = false;
    const rpmLimit = isHeavy ? 2200 : 3500;
    if (rpm > rpmLimit && !(pts[i - 1][4] > rpmLimit)) pushEv('rpm', i, rpm > rpmLimit + 500 ? 'high' : 'medium', rpm, rpmLimit, 'RPM', `Prekoračen dozvoljeni broj obrtaja: ${rpm.toLocaleString('de-DE')} RPM. Limit: ${rpmLimit.toLocaleString('de-DE')} RPM.`);
  }
  if (pts.length > 8 && rnd() < 0.3) { const i = rint(3, pts.length - 4); const val = round(rfl(0.42, 0.68), 2); pushEv('harsh_braking', i, val > 0.55 ? 'high' : 'medium', val, 0.4, 'g', `Naglo kočenje: usporenje ${val} g. Prag: 0,40 g.`); }
  if (pts.length > 8 && rnd() < 0.25) { const i = rint(2, pts.length - 5); const val = round(rfl(0.36, 0.55), 2); pushEv('harsh_acceleration', i, 'medium', val, 0.35, 'g', `Naglo ubrzanje: ${val} g. Prag: 0,35 g.`); }
  // geofence entry/exit along path
  const gfs = geofences.filter((g) => g.customerId === v.customerId);
  for (const g of gfs) {
    let prevIn = pointInPolygon([pts[0][1], pts[0][2]], g.polygon);
    for (let i = 1; i < pts.length; i++) {
      const inside = pointInPolygon([pts[i][1], pts[i][2]], g.polygon);
      if (inside !== prevIn) {
        pushEv(inside ? 'geofence_entry' : 'geofence_exit', i, g.type === 'restricted' ? 'high' : 'low', 0, 0, '', `${inside ? 'Ulazak u' : 'Izlazak iz'} zonu „${g.name}”.`);
        evs[evs.length - 1].geofenceId = g.id;
      }
      prevIn = inside;
    }
  }
  drivingEvents.push(...evs);
  routes.push({
    id, vehicleId: v.id, customerId: v.customerId, groupId: v.groupId, driverId, start: iso(startTime), end: iso(end),
    startAddress: P[fromKey].address, endAddress: P[toKey].address, startLat: path[0].p[0], startLng: path[0].p[1], endLat: path[path.length - 1].p[0], endLng: path[path.length - 1].p[1],
    startGeofenceId: startGf?.id ?? null, endGeofenceId: endGf?.id ?? null,
    distanceKm: round(dist, 1), durationMin, idleMin: Math.round(idleSec / 60), maxSpeed: Math.round(maxSpeed), avgSpeed: Math.round(dist / Math.max((t - idleSec) / 3600, 0.01)),
    fuelUsed, avgConsumption: avgCons, normative: v.normative, type: routeType, eventCount: evs.length, fuelStart, fuelEnd: round(fuelStart - fuelTotal, 1),
  });
  routePoints[id] = pts.map((p) => p.slice(0, 7));
  fuelLevel[v.id] = round(fuelStart - fuelTotal, 1);
  return { end, toKey };
}

function maybeRefuel(v, at, placeKey) {
  if (fuelLevel[v.id] < v.tankCapacity * 0.32) {
    const prev = fuelLevel[v.id]; const next = round(v.tankCapacity * rfl(0.88, 0.98), 1);
    const p = P[placeKey].p;
    fuelEvents.push({ id: `fe${fuelN++}`, vehicleId: v.id, customerId: v.customerId, routeId: null, timestamp: iso(at), lat: round(p[0] + 0.0012, 5), lng: round(p[1] - 0.001, 5), address: `${P[placeKey].address.split(',')[0]}, ${pick(['NIS Petrol', 'OMV', 'MOL', 'Lukoil', 'EKO'])} benzinska stanica`, previousLevel: prev, newLevel: next, difference: round(next - prev, 1), classification: 'refueling' });
    fuelLevel[v.id] = next;
  }
}

const activeVehicles = vehicles.filter((v) => v.gpsDeviceId);
for (let day = -(DAYS - 1); day <= 0; day++) {
  const date = dayAt(day, 0); const dow = date.getDay(); const weekend = dow === 0 || dow === 6;
  for (const v of activeVehicles) {
    const g = groups.find((x) => x.id === v.groupId);
    const base = g.basePlace; const home = homeOf[v.id];
    let current = home && day > -(DAYS - 1) ? home : base;
    const driverPool = custEmployees(v.customerId).filter((e) => e.groupIds.includes(v.groupId) && e.role !== 'customer_admin');
    const driverId = rnd() < 0.85 || !driverPool.length ? v.defaultDriverId : pick(driverPool).id;
    if (weekend) {
      if (v.id === 'v1') {
        let r = makeRoute(v, 'e4', current, 'PALIC_WEEKEND', dayAt(day, 9, rint(0, 40)));
        makeRoute(v, 'e4', 'PALIC_WEEKEND', current, new Date(r.end.getTime() + rint(4, 6) * 3600e3));
      } else if (rnd() < 0.18) {
        const dest = pick(destinations[v.groupId]);
        if (dest !== current) { const r = makeRoute(v, driverId, current, dest, dayAt(day, rint(8, 11), rint(0, 59))); makeRoute(v, driverId, dest, current, new Date(r.end.getTime() + rint(1, 3) * 3600e3)); }
      }
      continue;
    }
    if (rnd() < 0.08) continue; // vehicle idle that day
    let t = dayAt(day, rint(6, 7), rint(0, 59));
    if (home && current === home) { const r = makeRoute(v, driverId, home, base, t); current = base; t = new Date(r.end.getTime() + rint(15, 50) * 60e3); }
    const legs = rint(1, 2);
    for (let l = 0; l < legs; l++) {
      if (day === 0 && t.getHours() >= 9) break;
      let dest = pick(destinations[v.groupId]); if (dest === current) dest = pick(destinations[v.groupId].filter((d) => d !== current));
      maybeRefuel(v, new Date(t.getTime() - 12 * 60e3), current);
      const r = makeRoute(v, driverId, current, dest, t); current = dest;
      t = new Date(r.end.getTime() + rint(35, 140) * 60e3);
      if (haversine(P[current].p, P[base].p) > 140) break;
    }
    if (day === 0 && t.getHours() >= 10) continue;
    if (current !== base || home) {
      maybeRefuel(v, new Date(t.getTime() - 10 * 60e3), current);
      const back = home || base;
      if (back !== current) makeRoute(v, driverId, current, back, t);
    }
  }
}
// Fuel loss events (suspicious drops while parked)
for (const [vid, place, day, amount] of [['v14', 'SU_WH', -5, 38.5], ['v17', 'SU_WH', -3, 52.0], ['v24', 'NS_IND', -2, 61.4], ['v13', 'BT_SERVICE', -1, 22.7], ['v33', 'SZ_DEPOT', -4, 44.1]]) {
  const v = vehicles.find((x) => x.id === vid); const p = P[place].p; const prev = round(v.tankCapacity * rfl(0.5, 0.7), 1);
  fuelEvents.push({ id: `fe${fuelN++}`, vehicleId: vid, customerId: v.customerId, routeId: null, timestamp: iso(dayAt(day, rint(1, 4), rint(0, 59))), lat: round(p[0], 5), lng: round(p[1], 5), address: P[place].address, previousLevel: prev, newLevel: round(prev - amount, 1), difference: -amount, classification: 'fuel_loss' });
}
// fuel events inside routes for drivingEvents (fuel_increase / fuel_decrease) mirrored
for (const fe of fuelEvents) {
  const v = vehicles.find((x) => x.id === fe.vehicleId);
  const r = routes.filter((x) => x.vehicleId === fe.vehicleId && new Date(x.start) >= new Date(fe.timestamp)).sort((a, b) => a.start.localeCompare(b.start))[0];
  if (r) {
    fe.routeId = r.id;
    drivingEvents.push({ id: `ev${evN++}`, routeId: r.id, vehicleId: fe.vehicleId, driverId: r.driverId, customerId: v.customerId, type: fe.difference > 0 ? 'fuel_increase' : 'fuel_decrease', timestamp: fe.timestamp, lat: fe.lat, lng: fe.lng, severity: fe.difference > 0 ? 'low' : 'high', value: Math.abs(fe.difference), threshold: 10, unit: 'L', description: fe.difference > 0 ? `Nivo goriva povećan za ${String(fe.difference).replace('.', ',')} L.` : `Nivo goriva smanjen za ${String(Math.abs(fe.difference)).replace('.', ',')} L – moguć gubitak goriva.`, pointIndex: 0 });
    r.eventCount += 1;
  }
}
fuelEvents.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
drivingEvents.sort((a, b) => a.timestamp.localeCompare(b.timestamp));

// ---------- Driver identifications ----------
const driverIdentifications = vehicles.filter((v) => v.gpsDeviceId).map((v) => ({ vehicleId: v.id, activeDriverId: v.defaultDriverId, method: v.id === 'v1' ? 'rfid' : pick(['rfid', 'default']), identifiedAt: iso(dayAt(0, 6, rint(10, 55))) }));

// ---------- Inventory ----------
const inventory = []; let invN = 1;
const c1Vehicles = vehicles.filter((v) => v.customerId === 'c1');
const addInv = (category, customerId, name, identifier, vehicleId, status, validUntil, attributes, employeeId = null) => {
  const id = `i${invN++}`;
  const history = [];
  if (vehicleId) history.push({ date: iso(dayAt(-rint(30, 300), 10)), action: 'assigned', vehicleId, note: 'Inicijalno dodeljeno vozilu', user: 'Viktor Stojanović' });
  inventory.push({ id, category, customerId, name, identifier, vehicleId, employeeId, status, validUntil, attributes, history, createdAt: iso(dayAt(-rint(60, 500), 9)) });
  return id;
};
const tireBrands = ['Michelin', 'Continental', 'Bridgestone', 'Goodyear', 'Pirelli', 'Sava', 'Tigar'];
for (const v of c1Vehicles.slice(0, 12)) for (const pos of ['PL', 'PD', 'ZL', 'ZD'].slice(0, v.id === 'v1' || v.id === 'v13' ? 4 : 2)) {
  const b = pick(tireBrands); const dim = v.type === 'truck' ? '315/70 R22.5' : v.type === 'van' ? '205/65 R16C' : pick(['205/55 R16', '225/45 R17', '215/60 R17']);
  addInv('tires', 'c1', `${b} ${pick(['EcoContact', 'Primacy 4', 'Turanza', 'EfficientGrip', 'Cinturato', 'Intensa'])}`, `DOT ${rint(10, 52)}${rint(20, 25)}`, v.id, 'mounted', null, { brand: b, dimension: dim, position: pos, season: 'Letnja', treadDepth: round(rfl(3.2, 7.8), 1), km: rint(8000, 60000) });
}
for (const v of c1Vehicles.slice(0, 8)) addInv('tire_sets', 'c1', `Komplet ${pick(['zimskih', 'letnjih'])} guma – ${v.registration}`, `SET-${v.registration.replace(/-/g, '')}`, v.id, pick(['stored', 'mounted']), null, { season: pick(['Zimska', 'Letnja']), storage: pick(['Servisni centar BT – regal A3', 'Magacin Subotica – regal 12', 'Vulkanizer Topola']), dimension: v.type === 'van' ? '205/65 R16C' : '205/55 R16', count: 4, brand: pick(tireBrands) });
for (const v of c1Vehicles.slice(0, 10)) addInv('toll_tags', 'c1', `TAG Putevi Srbije – ${v.registration}`, `TAG-${rint(100000, 999999)}`, v.id, 'active', iso(dayAt(rint(-5, 400), 0)), { provider: 'JP Putevi Srbije', balance: rint(1500, 18000), currency: 'RSD', category: v.type === 'truck' ? 'IV' : v.type === 'van' ? 'IA' : 'I' });
addInv('toll_tags', 'c3', 'HU-GO e-matrica – AEB-412', 'HUGO-881245', 'v33', 'active', iso(dayAt(160, 0)), { provider: 'HU-GO', balance: 52000, currency: 'HUF', category: 'J4' });
for (const [i, v] of c1Vehicles.slice(0, 12).entries()) addInv('fuel_cards', 'c1', `${['NIS Petrol', 'OMV', 'MOL'][i % 3]} kartica`, `**** ${rint(1000, 9999)}`, v.id, i === 7 ? 'blocked' : 'active', iso(dayAt(rint(10, 700), 0)), { provider: ['NIS Petrol', 'OMV', 'MOL'][i % 3], monthlyLimit: rint(30, 120) * 1000, currency: 'RSD', pinHolder: employees.find((e) => e.id === v.defaultDriverId)?.firstName + ' ' + employees.find((e) => e.id === v.defaultDriverId)?.lastName });
for (const v of vehicles.slice(0, 32)) {
  addInv('insurance', v.customerId, `Obavezno osiguranje – ${v.registration}`, `POL-${rint(1000000, 9999999)}`, v.id, 'active', iso(dayAt(rint(-8, 340), 0)), { insurer: pick(['Dunav osiguranje', 'DDOR', 'Generali', 'Wiener Städtische', 'Triglav']), type: 'Obavezno (AO)', premium: rint(18000, 95000), currency: 'RSD', validFrom: iso(dayAt(-rint(20, 300), 0)) });
  if (rnd() < 0.4) addInv('insurance', v.customerId, `Kasko – ${v.registration}`, `KAS-${rint(1000000, 9999999)}`, v.id, 'active', iso(dayAt(rint(5, 360), 0)), { insurer: pick(['Generali', 'DDOR', 'Triglav']), type: 'Kasko', premium: rint(60000, 240000), currency: 'RSD', validFrom: iso(dayAt(-rint(20, 300), 0)) });
}
const serviceTypes = ['Mali servis', 'Veliki servis', 'Zamena ulja i filtera', 'Zamena kočionih pločica', 'Zamena zupčastog kaiša', 'Dijagnostika', 'Servis klime', 'Zamena akumulatora'];
for (let i = 0; i < 28; i++) { const v = pick(vehicles.slice(0, 26)); addInv('service_records', v.customerId, pick(serviceTypes), `RN-${2026}-${String(i + 101).padStart(4, '0')}`, v.id, 'completed', null, { date: iso(dayAt(-rint(5, 360), 10)), km: v.odometer - rint(1000, 30000), cost: rint(8000, 180000), currency: 'RSD', provider: pick(['Servis partner Sombor', 'AutoCentar Topola', 'Euro Truck Servis Subotica', 'Interni servis']) }); }
const defects = ['Oštećen retrovizor', 'Curenje ulja ispod motora', 'Neispravno levo stop svetlo', 'Ogrebotina na zadnjim vratima', 'Buka u prednjem ogibljenju', 'Upozorenje ABS na instrument tabli', 'Pukotina na vetrobranu', 'Neispravna klima', 'Istrošene metlice brisača', 'Oštećen branik'];
defects.forEach((d, i) => { const v = c1Vehicles[i * 2 % c1Vehicles.length]; addInv('defects', 'c1', d, `KV-${String(i + 1).padStart(3, '0')}`, v.id, ['open', 'in_repair', 'resolved'][i % 3], null, { reportedBy: employees.find((e) => e.id === v.defaultDriverId)?.firstName + ' ' + employees.find((e) => e.id === v.defaultDriverId)?.lastName, reportedAt: iso(dayAt(-rint(1, 40), 9)), severity: ['Nizak', 'Srednji', 'Visok'][i % 3], estimatedCost: rint(3000, 60000) }); });
for (const v of c1Vehicles.slice(0, 16)) addInv('first_aid', 'c1', 'Prva pomoć – komplet tip B', `PP-${rint(10000, 99999)}`, v.id, 'active', iso(dayAt(rint(-15, 500), 0)), { standard: 'SRPS Z.B2.001', manufacturer: pick(['Medikit', 'Lider prva pomoć', 'Sanitas']) });
for (const v of c1Vehicles.slice(0, 16)) addInv('fire_equipment', 'c1', `PP aparat ${v.type === 'truck' ? 'S-6' : 'S-2'}`, `PPA-${rint(10000, 99999)}`, v.id, 'active', iso(dayAt(rint(-10, 360), 0)), { type: v.type === 'truck' ? 'S-6 (prah)' : 'S-2 (prah)', lastInspection: iso(dayAt(-rint(30, 300), 0)), inspector: 'Vatrospas d.o.o.' });
for (const v of c1Vehicles.filter((x) => x.type !== 'other').slice(0, 9)) addInv('branding', 'c1', `${pick(['Kompletna folija', 'Logo na vratima', 'Zadnja vrata – kontakt'])} – ${v.registration}`, `BR-${rint(100, 999)}`, v.id, 'active', null, { supplier: pick(['Grafo Print Subotica', 'Reklam Studio NS']), appliedAt: iso(dayAt(-rint(60, 700), 0)), cost: rint(15000, 120000), currency: 'RSD' });
const rfidEmployees = employees.filter((e) => e.customerId === 'c1' || e.customerId === 'c2').slice(0, 20);
for (const e of rfidEmployees) {
  const id = addInv('rfid_cards', e.customerId, `RFID kartica – ${e.firstName} ${e.lastName}`, `${rint(10, 99)}:${rint(10, 99)}:${rint(10, 99)}:${rint(10, 99)}:${rint(10, 99)}`.replace(/(\d)(\d)/g, (m) => Number(m).toString(16).toUpperCase().padStart(2, '0')), null, 'active', null, { format: 'Mifare 13,56 MHz', issuedAt: iso(dayAt(-rint(30, 600), 0)) }, e.id);
  e.rfidCardId = id;
}
addInv('rfid_cards', 'c1', 'RFID kartica – rezervna #1', 'A4:19:7C:02:E1', null, 'stock', null, { format: 'Mifare 13,56 MHz', issuedAt: null });
addInv('rfid_cards', 'c1', 'RFID kartica – rezervna #2', 'B7:33:08:9D:4F', null, 'stock', null, { format: 'Mifare 13,56 MHz', issuedAt: null });

// ---------- Maintenance ----------
const maintenance = []; let mN = 1;
const MT = (vehicleId, category, title, dueDay, priority, status, dueMileageDelta = null, recurrence = 'none', assigneeId = 'e12') => {
  const v = vehicles.find((x) => x.id === vehicleId);
  maintenance.push({ id: `m${mN++}`, vehicleId, customerId: v.customerId, category, title, description: `${title} za vozilo ${v.registration} (${v.make} ${v.model}).`, dueDate: iso(dayAt(dueDay, 9)), dueMileage: dueMileageDelta ? v.odometer + dueMileageDelta : null, assigneeId, priority, status, recurrence, completedAt: status === 'completed' ? iso(dayAt(dueDay - rint(0, 2), 14)) : null, notify: { email: rnd() > 0.3, daysBefore: pick([3, 7, 14]), recipients: ['office@sat-trakt.rs'] }, createdAt: iso(dayAt(dueDay - rint(20, 60), 9)) });
};
MT('v14', 'service', 'Veliki servis', -6, 'high', 'open', -1200, 'mileage', 'e12');
MT('v2', 'technical_inspection', 'Tehnički pregled', -3, 'high', 'open', null, 'yearly', 'e2');
MT('v9', 'insurance', 'Obnova obaveznog osiguranja', -1, 'high', 'open', null, 'yearly', 'e1');
MT('v20', 'service', 'Servis hidraulike', -9, 'medium', 'in_progress', null, 'none', 'e15');
MT('v3', 'first_aid', 'Zamena kompleta prve pomoći', -2, 'low', 'open', null, 'none', 'e5');
MT('v1', 'oil_change', 'Zamena ulja i filtera', 0, 'medium', 'open', 400, 'mileage', 'e12');
MT('v13', 'tires', 'Zamena na zimske gume', 0, 'high', 'open', null, 'yearly', 'e12');
MT('v8', 'toll_tag', 'Dopuna TAG uređaja', 0, 'low', 'open', null, 'none', 'e13');
MT('v16', 'service', 'Mali servis', 2, 'medium', 'open', 1500, 'mileage', 'e12');
MT('v4', 'fire_extinguisher', 'Kontrola PP aparata', 3, 'medium', 'open', null, 'yearly', 'e12');
MT('v17', 'technical_inspection', 'Tahograf – periodična kalibracija', 4, 'high', 'open', null, 'yearly', 'e8');
MT('v10', 'tires', 'Zamena na zimske gume', 5, 'medium', 'open', null, 'yearly', 'e14');
MT('v11', 'fuel_card', 'Produženje gorivne kartice', 6, 'low', 'open', null, 'none', 'e6');
MT('v5', 'oil_change', 'Zamena ulja', 6, 'medium', 'open', 800, 'mileage', 'e2');
MT('v15', 'service', 'Zamena kočionih pločica', 10, 'high', 'open', null, 'none', 'e11');
MT('v6', 'technical_inspection', 'Tehnički pregled', 14, 'medium', 'open', null, 'yearly', 'e3');
MT('v19', 'insurance', 'Kasko – obnova polise', 18, 'medium', 'open', null, 'yearly', 'e1');
MT('v21', 'service', 'Veliki servis', 22, 'medium', 'open', 5000, 'mileage', 'e12');
MT('v18', 'first_aid', 'Zamena kompleta prve pomoći', 25, 'low', 'open', null, 'none', 'e9');
MT('v1', 'technical_inspection', 'Registracija i tehnički pregled', 31, 'high', 'open', null, 'yearly', 'e4');
MT('v12', 'service', 'Prvi servis', 38, 'low', 'open', 15000, 'none', 'e1');
MT('v23', 'service', 'Servis – 120.000 km', 9, 'high', 'open', 2500, 'mileage', 'e21');
MT('v28', 'insurance', 'Obnova osiguranja', 16, 'medium', 'open', null, 'yearly', 'e16');
MT('v33', 'technical_inspection', 'Műszaki vizsga / Tehnički pregled', 12, 'medium', 'open', null, 'yearly', 'e22');
MT('v2', 'oil_change', 'Zamena ulja i filtera', -20, 'medium', 'completed', null, 'none', 'e7');
MT('v13', 'service', 'Mali servis', -15, 'medium', 'completed', null, 'none', 'e12');
MT('v8', 'tires', 'Balansiranje točkova', -12, 'low', 'completed', null, 'none', 'e13');
MT('v16', 'fire_extinguisher', 'Kontrola PP aparata', -9, 'low', 'completed', null, 'none', 'e11');
MT('v19', 'technical_inspection', 'Tehnički pregled', -7, 'medium', 'completed', null, 'none', 'e12');
MT('v24', 'service', 'Zamena filtera goriva', -4, 'medium', 'completed', null, 'none', 'e21');

// ---------- Alerts ----------
const alerts = [
  { id: 'a1', customerId: 'c1', name: 'Prekoračenje brzine – autoput', category: 'speeding', enabled: true, vehicleIds: [], groupIds: ['g1', 'g2'], thresholdMode: 'absolute', threshold: 130, min: null, max: null, duration: 10, severity: 'high', channels: ['email', 'sms'], recipients: ['office@sat-trakt.rs', '+381 64 120 4455'], createdAt: iso(dayAt(-90, 9)) },
  { id: 'a2', customerId: 'c1', name: 'Brzina iznad ograničenja +20%', category: 'speeding', enabled: true, vehicleIds: [], groupIds: ['g3'], thresholdMode: 'percent', threshold: 20, min: null, max: null, duration: 15, severity: 'medium', channels: ['email'], recipients: ['logistika@sat-trakt.rs'], createdAt: iso(dayAt(-80, 9)) },
  { id: 'a3', customerId: 'c1', name: 'Obrtaji motora van opsega', category: 'rpm', enabled: true, vehicleIds: ['v13', 'v14', 'v15', 'v17'], groupIds: [], thresholdMode: 'absolute', threshold: null, min: 600, max: 2200, duration: 30, severity: 'medium', channels: ['email'], recipients: ['logistika@sat-trakt.rs'], createdAt: iso(dayAt(-70, 9)) },
  { id: 'a4', customerId: 'c1', name: 'Sumnjiv pad nivoa goriva', category: 'fuel', enabled: true, vehicleIds: [], groupIds: ['g3'], thresholdMode: 'absolute', threshold: 15, min: null, max: null, duration: 0, severity: 'high', channels: ['email', 'sms'], recipients: ['office@sat-trakt.rs', '+381 64 120 4455'], createdAt: iso(dayAt(-60, 9)) },
  { id: 'a5', customerId: 'c1', name: 'Ulazak u zabranjenu zonu', category: 'geofence_entry', enabled: true, vehicleIds: [], groupIds: ['g1', 'g2', 'g3', 'g4'], thresholdMode: 'absolute', threshold: null, geofenceId: 'gf13', min: null, max: null, duration: 0, severity: 'high', channels: ['sms'], recipients: ['+381 64 120 4455'], createdAt: iso(dayAt(-50, 9)) },
  { id: 'a6', customerId: 'c1', name: 'Izlazak iz magacina Subotica', category: 'geofence_exit', enabled: false, vehicleIds: [], groupIds: ['g3'], thresholdMode: 'absolute', threshold: null, geofenceId: 'gf3', min: null, max: null, duration: 0, severity: 'low', channels: ['email'], recipients: ['logistika@sat-trakt.rs'], createdAt: iso(dayAt(-40, 9)) },
  { id: 'a7', customerId: 'c1', name: 'Uređaj ne komunicira', category: 'device_offline', enabled: true, vehicleIds: [], groupIds: ['g1', 'g2', 'g3', 'g4'], thresholdMode: 'absolute', threshold: 60, min: null, max: null, duration: 60, severity: 'medium', channels: ['email'], recipients: ['podrska@sat-trakt.rs'], createdAt: iso(dayAt(-30, 9)) },
  { id: 'a8', customerId: 'c1', name: 'Istek osiguranja', category: 'insurance_expiration', enabled: true, vehicleIds: [], groupIds: ['g1', 'g2', 'g3', 'g4'], thresholdMode: 'absolute', threshold: 14, min: null, max: null, duration: 0, severity: 'medium', channels: ['email'], recipients: ['office@sat-trakt.rs'], createdAt: iso(dayAt(-20, 9)) },
  { id: 'a9', customerId: 'c1', name: 'Rok za servis', category: 'maintenance', enabled: true, vehicleIds: [], groupIds: ['g1', 'g2', 'g3', 'g4'], thresholdMode: 'absolute', threshold: 7, min: null, max: null, duration: 0, severity: 'low', channels: ['email'], recipients: ['servis@sat-trakt.rs'], createdAt: iso(dayAt(-15, 9)) },
  { id: 'a10', customerId: 'c1', name: 'Vozilo neaktivno 48h', category: 'inactivity', enabled: false, vehicleIds: [], groupIds: ['g2'], thresholdMode: 'absolute', threshold: 48, min: null, max: null, duration: 0, severity: 'low', channels: ['email'], recipients: ['office@sat-trakt.rs'], createdAt: iso(dayAt(-10, 9)) },
  { id: 'a11', customerId: 'c2', name: 'Brzina kamiona > 90 km/h', category: 'speeding', enabled: true, vehicleIds: [], groupIds: ['g5'], thresholdMode: 'absolute', threshold: 90, min: null, max: null, duration: 20, severity: 'high', channels: ['email', 'sms'], recipients: ['dispecer@dunavtrans.rs'], createdAt: iso(dayAt(-90, 9)) },
  { id: 'a12', customerId: 'c3', name: 'Istek opreme prve pomoći', category: 'equipment_expiration', enabled: true, vehicleIds: [], groupIds: ['g7', 'g8'], thresholdMode: 'absolute', threshold: 30, min: null, max: null, duration: 0, severity: 'low', channels: ['email'], recipients: ['info@pannonlogistik.hu'], createdAt: iso(dayAt(-60, 9)) },
];

// ---------- Notifications (history) ----------
const notifications = []; let nN = 1;
const alertEvents = drivingEvents.filter((e) => ['speeding', 'fuel_decrease', 'geofence_entry', 'rpm'].includes(e.type));
for (const ev of alertEvents.filter((_, i) => i % 3 === 0).slice(-60)) {
  const rule = ev.type === 'speeding' ? alerts.find((a) => a.customerId === ev.customerId && a.category === 'speeding') : ev.type === 'rpm' ? alerts.find((a) => a.id === 'a3') : ev.type === 'fuel_decrease' ? alerts.find((a) => a.id === 'a4') : ev.geofenceId === 'gf13' ? alerts.find((a) => a.id === 'a5') : null;
  if (!rule || rule.customerId !== ev.customerId) continue;
  const v = vehicles.find((x) => x.id === ev.vehicleId);
  for (const channel of rule.channels) notifications.push({ id: `n${nN++}`, customerId: ev.customerId, timestamp: ev.timestamp, type: 'alert', category: rule.category, ruleId: rule.id, vehicleId: ev.vehicleId, eventId: ev.id, severity: rule.severity, title: `${rule.name} – ${v.registration}`, message: ev.description, channel, recipients: rule.recipients.filter((r) => (channel === 'sms' ? r.startsWith('+') : r.includes('@'))), status: rnd() < 0.95 ? 'delivered' : 'failed', read: true });
}
notifications.push({ id: `n${nN++}`, customerId: 'c1', timestamp: iso(dayAt(0, 7, 2)), type: 'maintenance', category: 'maintenance', ruleId: 'a9', vehicleId: 'v1', severity: 'medium', title: 'Rok za zamenu ulja – BT-048-AA', message: 'Zamena ulja i filtera dospeva danas.', channel: 'email', recipients: ['servis@sat-trakt.rs'], status: 'delivered', read: false });
notifications.push({ id: `n${nN++}`, customerId: 'c1', timestamp: iso(dayAt(0, 6, 30)), type: 'report', category: 'report', ruleId: 'rt1', vehicleId: null, severity: 'low', title: 'Dnevni izveštaj o kretanju je poslat', message: 'Automatski izveštaj „Dnevni pregled vožnji – Monteri” poslat na 2 adrese (PDF).', channel: 'email', recipients: ['office@sat-trakt.rs', 'lajbi@sat-trakt.rs'], status: 'delivered', read: false });
notifications.push({ id: `n${nN++}`, customerId: 'c1', timestamp: iso(dayAt(0, 5, 12)), type: 'alert', category: 'device_offline', ruleId: 'a7', vehicleId: 'v20', severity: 'medium', title: 'Uređaj ne komunicira – BT-402-AP', message: 'GPS uređaj nije poslao podatke duže od 60 minuta.', channel: 'email', recipients: ['podrska@sat-trakt.rs'], status: 'delivered', read: false });
notifications.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
notifications.slice(0, 6).forEach((n) => { n.read = false; });

// ---------- Report templates ----------
const reportTemplates = [
  { id: 'rt1', customerId: 'c1', name: 'Dnevni pregled vožnji – Monteri', dataset: 'routes', columns: ['vehicle', 'driver', 'start', 'startAddress', 'end', 'endAddress', 'distanceKm', 'durationMin', 'maxSpeed', 'fuelUsed'], groupBy: 'vehicle', sortBy: 'start', sortDir: 'asc', vehicleIds: [], groupIds: ['g1'], period: 'yesterday', schedule: 'daily', scheduleTime: '06:30', weekday: 1, monthDay: 1, format: 'pdf', recipients: ['office@sat-trakt.rs', 'lajbi@sat-trakt.rs'], enabled: true, lastRun: iso(dayAt(0, 6, 30)), createdAt: iso(dayAt(-60, 9)) },
  { id: 'rt2', customerId: 'c1', name: 'Nedeljna potrošnja goriva – Logistika', dataset: 'routes', columns: ['vehicle', 'distanceKm', 'fuelUsed', 'avgConsumption', 'normative', 'difference'], groupBy: 'vehicle', sortBy: 'difference', sortDir: 'desc', vehicleIds: [], groupIds: ['g3'], period: 'last7', schedule: 'weekly', scheduleTime: '07:00', weekday: 1, monthDay: 1, format: 'xlsx', recipients: ['logistika@sat-trakt.rs'], enabled: true, lastRun: iso(dayAt(-4, 7)), createdAt: iso(dayAt(-50, 9)) },
  { id: 'rt3', customerId: 'c1', name: 'Mesečni izveštaj o prekršajima', dataset: 'events', columns: ['timestamp', 'vehicle', 'driver', 'type', 'severity', 'value', 'threshold', 'description'], groupBy: 'driver', sortBy: 'timestamp', sortDir: 'desc', vehicleIds: [], groupIds: [], period: 'thisMonth', schedule: 'monthly', scheduleTime: '08:00', weekday: 1, monthDay: 1, format: 'pdf', recipients: ['office@sat-trakt.rs'], enabled: true, lastRun: iso(dayAt(-29, 8)), createdAt: iso(dayAt(-120, 9)) },
  { id: 'rt4', customerId: 'c1', name: 'Točenja goriva – CSV za knjigovodstvo', dataset: 'fuel', columns: ['timestamp', 'vehicle', 'address', 'previousLevel', 'newLevel', 'difference', 'classification'], groupBy: 'none', sortBy: 'timestamp', sortDir: 'asc', vehicleIds: [], groupIds: [], period: 'last7', schedule: 'weekly', scheduleTime: '09:00', weekday: 5, monthDay: 1, format: 'csv', recipients: ['racunovodstvo@sat-trakt.rs'], enabled: false, lastRun: null, createdAt: iso(dayAt(-20, 9)) },
];

// ---------- Classification rules ----------
const classificationRules = [
  { id: 'cr1', customerId: 'c1', from: 'business', to: 'business', result: 'business', builtIn: true },
  { id: 'cr2', customerId: 'c1', from: 'private', to: 'private', result: 'private', builtIn: true },
  { id: 'cr3', customerId: 'c1', from: 'private', to: 'business', result: 'unclassified', builtIn: false },
  { id: 'cr4', customerId: 'c1', from: 'business', to: 'private', result: 'unclassified', builtIn: false },
];

// ---------- Activity log ----------
const activityLog = [
  { id: 'al1', timestamp: iso(dayAt(-3, 11, 20)), userName: 'Viktor Stojanović', customerId: 'c1', entityType: 'vehicle', entityId: 'v1', action: 'Izmenjen normativ potrošnje (7,0 → 7,2 L/100 km)' },
  { id: 'al2', timestamp: iso(dayAt(-6, 9, 5)), userName: 'Robert Pudelka', customerId: 'c1', entityType: 'vehicle', entityId: 'v1', action: 'Izvršena provera komunikacije GPS uređaja' },
  { id: 'al3', timestamp: iso(dayAt(-12, 14, 40)), userName: 'Ištvan Lajbi', customerId: 'c1', entityType: 'vehicle', entityId: 'v1', action: 'Dodeljen podrazumevani vozač Milan Vukelić' },
  { id: 'al4', timestamp: iso(dayAt(-1, 16, 2)), userName: 'Viktor Stojanović', customerId: 'c1', entityType: 'group', entityId: 'g3', action: 'Vozilo NS-845-CK premešteno u grupu Logistika' },
  { id: 'al5', timestamp: iso(dayAt(-2, 10, 12)), userName: 'Nikola Simić', customerId: 'c2', entityType: 'customer', entityId: 'c2', action: 'Ažurirani kontakt podaci klijenta' },
];

// ---------- Gazetteer for address search ----------
const gazetteer = [
  ...Object.entries(P).map(([k, v]) => ({ id: k, label: v.address, lat: v.p[0], lng: v.p[1], kind: 'address' })),
  ...Object.entries(N).map(([k, v]) => ({ id: `node_${k}`, label: NODE_LABEL[k], lat: v[0], lng: v[1], kind: k === 'SU_SEG' || k === 'ZEMUN' || k === 'OCSA' || k === 'ROSZKE' ? 'street' : 'city' })),
  { id: 'st_e75_bt', label: 'Autoput E-75, Bačka Topola – Mali Iđoš', lat: 45.762, lng: 19.648, kind: 'street' },
  { id: 'st_m5', label: 'M5 autópálya, Kiskunfélegyháza', lat: 46.712, lng: 19.85, kind: 'street' },
  { id: 'st_ns_bul', label: 'Novi Sad, Bulevar oslobođenja', lat: 45.258, lng: 19.837, kind: 'street' },
  { id: 'st_su_kor', label: 'Subotica, Korzo', lat: 46.1, lng: 19.666, kind: 'street' },
  { id: 'st_bt_gl', label: 'Bačka Topola, Glavna', lat: 45.8155, lng: 19.633, kind: 'street' },
];

// ---------- Nikola Simić: SuperAdmin with own employee record, company car and RFID card ----------
// Appended after all other generation so the rest of the dataset stays unchanged.
{
  const nik = E_('e26', 'c1', 'Nikola', 'Simić', 'superadmin', ['g2'], 'Direktor platforme ST Fleet Solutions', {
    address: 'Subotica, Trg slobode 4', licenseCategories: ['B'], hiredAt: iso(new Date(2016, 2, 1)), birthDate: iso(new Date(1984, 5, 18)),
  });
  nik.email = 'nikola.simic@stfleetsolutions.rs';
  employees.push(nik);
  users.find((u) => u.id === 'u1').employeeId = nik.id;

  const car = V('v41', 'c1', 'g2', 'SU-001-ST', 'car', 'Volkswagen', 'Arteon', 2024, 66, 6.1, nik.id, true, { fuelType: 'Dizel', color: 'Crna' });
  delete car.hasGpsPlanned;
  car.engine = '2.0 TDI'; car.power = 147; car.registrationExpiry = iso(dayAt(210, 0));
  const devId = `d${devN++}`;
  gpsDevices.push({
    id: devId, customerId: 'c1', model: 'Teltonika FMC130', imei: '352093081455120', serial: 'SN58120931', firmware: MODELS['Teltonika FMC130'].fw, vehicleId: car.id,
    simNumber: '+381 64 5512093', simOperator: 'mts', installedAt: iso(dayAt(-240, 10)), status: 'online', supports: MODELS['Teltonika FMC130'].supports, primary: true, notes: '',
  });
  car.gpsDeviceId = devId;
  vehicles.push(car);
  driverIdentifications.push({ vehicleId: car.id, activeDriverId: nik.id, method: 'rfid', identifiedAt: iso(dayAt(0, 7, 12)) });

  nik.rfidCardId = addInv('rfid_cards', 'c1', 'RFID kartica – Nikola Simić', '7E:21:C4:0B:93', null, 'active', iso(dayAt(700, 0)), { format: 'Mifare 13,56 MHz', issuedAt: iso(dayAt(-180, 0)) }, nik.id);

  fuelLevel[car.id] = 52;
  const plan = {
    [-7]: [['SU_CENTER', 'NS_CUST'], ['NS_CUST', 'SU_CENTER']],
    [-6]: [['SU_CENTER', 'BT_OFFICE'], ['BT_OFFICE', 'SU_CENTER']],
    [-5]: [['SU_CENTER', 'BG_CUST'], ['BG_CUST', 'NS_CUST'], ['NS_CUST', 'SU_CENTER']],
    [-4]: [['SU_CENTER', 'SZ_CENTER'], ['SZ_CENTER', 'SU_CENTER']],
    [-3]: [['SU_CENTER', 'BT_OFFICE'], ['BT_OFFICE', 'SO_SERVICE'], ['SO_SERVICE', 'SU_CENTER']],
    [-2]: [['SU_CENTER', 'PALIC_WEEKEND'], ['PALIC_WEEKEND', 'SU_CENTER']],
    [-1]: [['SU_CENTER', 'NS_CUST'], ['NS_CUST', 'SU_CENTER']],
    [0]: [['SU_CENTER', 'BT_OFFICE']],
  };
  for (const [day, legs] of Object.entries(plan)) {
    let t = dayAt(Number(day), Number(day) === -2 ? 10 : 7, 20 + Math.abs(Number(day)) * 4);
    for (const [from, to] of legs) {
      const r = makeRoute(car, nik.id, from, to, t);
      t = new Date(r.end.getTime() + (90 + Math.abs(Number(day)) * 11) * 60e3);
    }
  }
}

const meta = { baseDate: BASE_DATE, generatedAt: new Date().toISOString(), version: 1 };

const write = (name, data) => fs.writeFileSync(path.join(OUT, name), JSON.stringify(data));
write('meta.json', meta);
write('customers.json', customers);
write('users.json', users);
write('employees.json', employees);
write('groups.json', groups.map(({ basePlace, ...g }) => g));
write('vehicles.json', vehicles);
write('gps-devices.json', gpsDevices);
write('driver-identifications.json', driverIdentifications);
write('routes.json', routes);
write('route-points.json', routePoints);
write('driving-events.json', drivingEvents);
write('fuel-events.json', fuelEvents);
write('geofences.json', geofences);
write('inventory.json', inventory);
write('maintenance.json', maintenance);
write('alerts.json', alerts);
write('report-templates.json', reportTemplates);
write('notifications.json', notifications);
write('classification-rules.json', classificationRules);
write('activity-log.json', activityLog);
write('gazetteer.json', gazetteer);
write('road-network.json', { nodes: N, edges: E, labels: NODE_LABEL, places: P });


// ---------- Credentials file (KORISNICKI-NALOZI.md) ----------
const ROLE_TXT = { superadmin: 'SuperAdmin', customer_admin: 'Fleet Manager Customer Admin', fleet_admin: 'Fleet Manager Admin', fleet_manager: 'Fleet Manager', driver: 'Vozač', gps_integrator: 'GPS Integrator' };
const SCOPE_TXT = { u1: 'Cela platforma (svi klijenti), RFID kartica i službeno vozilo SU-001-ST', u2: 'SAT-TRAKT – sve grupe i vozila', u3: 'SAT-TRAKT / Monteri', u4: 'SAT-TRAKT / Monteri', u5: 'Dodeljeno vozilo BT-048-AA', u6: 'GPS uređaji – SAT-TRAKT i DunavTrans (bez mape)' };
const md = [
  '# ST Fleet Solutions – korisnički nalozi',
  '',
  'Nalozi za prijavu na platformu. Adresa aplikacije posle pokretanja:',
  '',
  '- Docker: <http://localhost:8080> (`docker compose up --build`)',
  '- Razvoj: <http://localhost:5173> (`npm install && npm run dev`)',
  '',
  '| Korisnik | Uloga | Opseg | Email | Lozinka |',
  '|---|---|---|---|---|',
  ...users.map((u) => `| ${u.name} | ${ROLE_TXT[u.role]} | ${SCOPE_TXT[u.id]} | \`${CREDENTIALS[u.id].email}\` | \`${CREDENTIALS[u.id].password}\` |`),
  '',
  '## Napomene',
  '',
  '- U aplikaciji se čuvaju samo SHA-256 heševi lozinki (`src/data/users.json`).',
  '- Posle 5 pogrešnih pokušaja prijava se blokira na 30 sekundi.',
  '- Lozinka se može promeniti na stranici **Moj profil → Lozinka i prijava**. Promena važi samo u tom pregledaču; SuperAdmin može vratiti početno stanje u **Podešavanja → Podaci i rezervne kopije → Početno stanje**, čime se vraćaju i lozinke iz ove tabele.',
  '- Korisnici sa dodeljenom RFID karticom (Nikola, Viktor, Lajbi, Đurica, Vukelić) na stranici **Moj profil** vide i sopstvene vožnje.',
  '- Ovaj fajl generiše `npm run generate-data`.',
  '',
];
fs.writeFileSync(path.resolve(process.cwd(), 'KORISNICKI-NALOZI.md'), md.join('\n'));

const pointsCount = Object.values(routePoints).reduce((s, a) => s + a.length, 0);
console.log(`customers ${customers.length}, employees ${employees.length}, vehicles ${vehicles.length}, devices ${gpsDevices.length}, groups ${groups.length}`);
console.log(`routes ${routes.length}, points ${pointsCount}, events ${drivingEvents.length}, fuel ${fuelEvents.length}, geofences ${geofences.length}, inventory ${inventory.length}, maintenance ${maintenance.length}`);
const byType = {}; for (const e of drivingEvents) byType[e.type] = (byType[e.type] || 0) + 1; console.log(byType);
const rt = {}; for (const r of routes) rt[r.type] = (rt[r.type] || 0) + 1; console.log(rt);
