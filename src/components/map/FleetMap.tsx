import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MapContainer, Marker, Polygon, Polyline, Popup, TileLayer, Tooltip, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import {
  Crosshair,
  Expand,
  Layers,
  MapPinned,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Route as RouteIcon,
  Siren,
  Tag,
} from 'lucide-react';
import { useSession } from '@/store/session';
import { centroid } from '@/lib/geo';
import { useOutsideWork } from '@/hooks/useChecks';
import { useDb } from '@/store/db';
import { useUi } from '@/store/ui';
import { cn, Popover, MenuItem } from '@/components/ui';
import { EVENT_META, GEOFENCE_META } from '@/lib/labels';
import { dotIcon, eventIcon, flagIcon, pinIcon, vehicleIcon } from './icons';
import { ROUTE_POINTS } from '@/lib/seed';
import type { DrivingEvent, Geofence, MapLayerKey, RoutePoint, Vehicle, VehicleLive } from '@/types';
import type { LatLng } from '@/lib/geo';
import { fmtDateTime, fmtKmh, fmtNum } from '@/lib/format';
import { SEVERITY_LABELS } from '@/lib/labels';

const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> saradnici';
export const TILE_LAYERS: Record<MapLayerKey, { label: string; url: string; attribution: string; maxZoom?: number; className?: string }> = {
  light: { label: 'Svetla mapa', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: OSM_ATTR, maxZoom: 19, className: 'tiles-light' },
  streets: { label: 'OpenStreetMap', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: OSM_ATTR, maxZoom: 19 },
  dark: { label: 'Tamna mapa', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: OSM_ATTR, maxZoom: 19, className: 'tiles-dark' },
  satellite: {
    label: 'Satelitski snimak',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics',
    maxZoom: 18,
  },
};

export function useEffectiveLayer(): MapLayerKey {
  const pref = useSession((s) => s.mapLayer);
  const theme = useSession((s) => s.theme);
  const def = useDb((s) => s.db.settings.defaultMapLayer);
  if (pref !== 'auto') return pref;
  if (theme === 'dark' && (def === 'light' || def === 'streets')) return 'dark';
  return def;
}

export interface FleetMapProps {
  children?: ReactNode;
  className?: string;
  onFit?: () => void;
  onCenter?: () => void;
  controls?: boolean;
  toggles?: ('trails' | 'geofences' | 'events' | 'labels')[];
  center?: LatLng;
  zoom?: number;
  overlay?: ReactNode;
}

export function FleetMap({ children, className, onFit, onCenter, controls = true, toggles = ['trails', 'geofences', 'events', 'labels'], center = [45.62, 19.85], zoom = 8, overlay }: FleetMapProps) {
  const layer = useEffectiveLayer();
  const wrap = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const [fs, setFs] = useState(false);
  useEffect(() => {
    const h = () => {
      setFs(!!document.fullscreenElement);
      setTimeout(() => map?.invalidateSize(), 120);
    };
    document.addEventListener('fullscreenchange', h);
    return () => document.removeEventListener('fullscreenchange', h);
  }, [map]);
  useEffect(() => {
    if (!map || !wrap.current) return;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, [map]);
  const t = TILE_LAYERS[layer];
  return (
    <div ref={wrap} className={cn('relative h-full w-full overflow-hidden', className)}>
      <MapContainer ref={setMap} center={center} zoom={zoom} zoomControl={false} className="h-full w-full" preferCanvas={false} attributionControl>
        <TileLayer key={layer} url={t.url} attribution={t.attribution} maxZoom={t.maxZoom ?? 19} className={t.className} />
        {children}
      </MapContainer>
      {overlay}
      {controls && map && (
        <MapControls
          map={map}
          onFit={onFit}
          onCenter={onCenter}
          toggles={toggles}
          fullscreen={fs}
          onFullscreen={() => (document.fullscreenElement ? document.exitFullscreen() : wrap.current?.requestFullscreen())}
        />
      )}
    </div>
  );
}

function CtrlBtn({ icon: Icon, onClick, title, active }: { icon: typeof Plus; onClick: () => void; title: string; active?: boolean }) {
  return (
    <button
      onClick={onClick}
      title={title}
      aria-label={title}
      className={cn(
        'flex h-9 w-9 items-center justify-center transition first:rounded-t-xl last:rounded-b-xl',
        active ? 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800',
      )}
    >
      <Icon size={17} />
    </button>
  );
}

function MapControls({
  map,
  onFit,
  onCenter,
  toggles,
  fullscreen,
  onFullscreen,
}: {
  map: L.Map;
  onFit?: () => void;
  onCenter?: () => void;
  toggles: string[];
  fullscreen: boolean;
  onFullscreen: () => void;
}) {
  const t = useUi((s) => s.mapToggles);
  const setUi = useUi((s) => s.set);
  const layer = useEffectiveLayer();
  const setLayer = useSession((s) => s.setMapLayer);
  const flip = (k: keyof typeof t) => setUi({ mapToggles: { ...t, [k]: !t[k] } });
  const group = 'flex flex-col divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-white/95 shadow-lg backdrop-blur-sm dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-900/95';
  return (
    <div className="absolute right-3 top-3 z-500 flex flex-col gap-2">
      <div className={group}>
        <CtrlBtn icon={Plus} title="Uvećaj" onClick={() => map.zoomIn()} />
        <CtrlBtn icon={Minus} title="Umanji" onClick={() => map.zoomOut()} />
      </div>
      <div className={group}>
        {onFit && <CtrlBtn icon={Expand} title="Prikaži sva izabrana vozila" onClick={onFit} />}
        {onCenter && <CtrlBtn icon={Crosshair} title="Centriraj izabrano vozilo" onClick={onCenter} />}
        <Popover
          side="left"
          trigger={({ toggle }) => <CtrlBtn icon={Layers} title="Slojevi mape" onClick={toggle} />}
          className="w-52"
        >
          {(close) => (
            <div>
              <div className="px-2.5 pb-1 pt-1 text-xs font-semibold uppercase tracking-wider text-slate-400">Podloga mape</div>
              {(Object.keys(TILE_LAYERS) as MapLayerKey[]).map((k) => (
                <MenuItem key={k} active={layer === k} onClick={() => (setLayer(k), close())}>
                  {TILE_LAYERS[k].label}
                </MenuItem>
              ))}
              <MenuItem onClick={() => (setLayer('auto'), close())}>Automatski (po temi)</MenuItem>
            </div>
          )}
        </Popover>
        <CtrlBtn icon={fullscreen ? Minimize2 : Maximize2} title={fullscreen ? 'Izađi iz punog ekrana' : 'Pun ekran'} onClick={onFullscreen} />
      </div>
      <div className={group}>
        {toggles.includes('trails') && <CtrlBtn icon={RouteIcon} title="Tragovi kretanja" active={t.trails} onClick={() => flip('trails')} />}
        {toggles.includes('geofences') && <CtrlBtn icon={MapPinned} title="Specijalne lokacije" active={t.geofences} onClick={() => flip('geofences')} />}
        {toggles.includes('events') && <CtrlBtn icon={Siren} title="Markeri događaja" active={t.events} onClick={() => flip('events')} />}
        {toggles.includes('labels') && <CtrlBtn icon={Tag} title="Registarske oznake" active={t.labels} onClick={() => flip('labels')} />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- helpers

export function FitBounds({ points, nonce, padding = [60, 60], maxZoom = 15 }: { points: LatLng[]; nonce: unknown; padding?: [number, number]; maxZoom?: number }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    map.invalidateSize();
    if (points.length === 1) {
      map.flyTo(points[0], Math.max(map.getZoom(), 13), { duration: 0.6 });
      return;
    }
    map.flyToBounds(L.latLngBounds(points), { padding, maxZoom, duration: 0.6 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);
  return null;
}

export function FlyTo({ to, nonce, zoom = 14 }: { to: LatLng | null; nonce: unknown; zoom?: number }) {
  const map = useMap();
  useEffect(() => {
    if (to) map.flyTo(to, Math.max(map.getZoom(), zoom), { duration: 0.7 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);
  return null;
}

// ---------------------------------------------------------------- vehicles

export function VehicleMarkers({
  vehicles,
  positions,
  selectedId,
  onClick,
  popup,
  showTrails,
  showLabels,
  popupVehicleId,
}: {
  vehicles: Vehicle[];
  positions: Record<string, VehicleLive>;
  selectedId?: string | null;
  onClick?: (v: Vehicle) => void;
  popup?: (v: Vehicle, live: VehicleLive) => ReactNode;
  showTrails?: boolean;
  showLabels?: boolean;
  popupVehicleId?: string | null;
}) {
  return (
    <>
      {showTrails &&
        vehicles.map((v) => {
          const live = positions[v.id];
          if (!live || live.state !== 'moving' || live.trail.length < 2) return null;
          return <Polyline key={`t-${v.id}`} positions={live.trail} pathOptions={{ color: '#16a34a', weight: 4, opacity: 0.55, lineCap: 'round' }} />;
        })}
      {vehicles.map((v) => {
        const live = positions[v.id];
        if (!live || live.state === 'nogps') return null;
        return <VehicleMarker key={v.id} v={v} live={live} selected={selectedId === v.id} onClick={onClick} popup={popup} label={showLabels ? v.registration : undefined} openPopup={popupVehicleId === v.id} />;
      })}
    </>
  );
}

function VehicleMarker({
  v,
  live,
  selected,
  onClick,
  popup,
  label,
  openPopup,
}: {
  v: Vehicle;
  live: VehicleLive;
  selected: boolean;
  onClick?: (v: Vehicle) => void;
  popup?: (v: Vehicle, live: VehicleLive) => ReactNode;
  label?: string;
  openPopup?: boolean;
}) {
  const ref = useRef<L.Marker>(null);
  useEffect(() => {
    if (openPopup) setTimeout(() => ref.current?.openPopup(), 700);
  }, [openPopup]);
  const icon = useMemo(() => vehicleIcon(v.type, live.state, live.heading, { selected, label, dim: live.state === 'offline' }), [v.type, live.state, live.heading, selected, label]);
  return (
    <Marker ref={ref} position={[live.lat, live.lng]} icon={icon} zIndexOffset={selected ? 1000 : live.state === 'moving' ? 500 : 0} eventHandlers={{ click: () => onClick?.(v) }}>
      {popup && (
        <Popup minWidth={290} maxWidth={320} autoPan closeButton>
          {popup(v, live)}
        </Popup>
      )}
    </Marker>
  );
}

// ---------------------------------------------------------------- routes

export function interpolateAt(points: RoutePoint[], t: number) {
  if (!points.length) return null;
  if (t <= points[0][0]) return { lat: points[0][1], lng: points[0][2], speed: points[0][3], rpm: points[0][4], fuel: points[0][5], ign: points[0][6], idx: 0, heading: 0 };
  for (let i = 1; i < points.length; i++) {
    if (points[i][0] >= t) {
      const a = points[i - 1];
      const b = points[i];
      const f = (t - a[0]) / Math.max(1, b[0] - a[0]);
      const heading = (Math.atan2(b[2] - a[2], b[1] - a[1]) * 180) / Math.PI;
      return {
        lat: a[1] + (b[1] - a[1]) * f,
        lng: a[2] + (b[2] - a[2]) * f,
        speed: Math.round(a[3] + (b[3] - a[3]) * f),
        rpm: Math.round(a[4] + (b[4] - a[4]) * f),
        fuel: Math.round((a[5] + (b[5] - a[5]) * f) * 10) / 10,
        ign: b[6],
        idx: i,
        heading: (heading + 360) % 360,
      };
    }
  }
  const l = points[points.length - 1];
  return { lat: l[1], lng: l[2], speed: l[3], rpm: l[4], fuel: l[5], ign: l[6], idx: points.length - 1, heading: 0 };
}

export function RouteLayer({
  routeId,
  color = '#2b7fff',
  events = [],
  showEvents = true,
  eventTypes,
  cursor,
  vehicleType = 'van',
  highlightEventId,
  onEventClick,
}: {
  routeId: string;
  color?: string;
  events?: DrivingEvent[];
  showEvents?: boolean;
  eventTypes?: string[];
  cursor?: number | null;
  vehicleType?: Vehicle['type'];
  highlightEventId?: string | null;
  onEventClick?: (e: DrivingEvent) => void;
}) {
  const pts = ROUTE_POINTS[routeId] ?? [];
  const line = useMemo(() => pts.map((p) => [p[1], p[2]] as LatLng), [pts]);
  const pos = cursor !== null && cursor !== undefined ? interpolateAt(pts, cursor) : null;
  const played = useMemo(() => (pos ? [...line.slice(0, pos.idx), [pos.lat, pos.lng] as LatLng] : []), [line, pos]);
  if (!pts.length) return null;
  return (
    <>
      <Polyline positions={line} pathOptions={{ color: '#ffffff', weight: 9, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }} />
      <Polyline positions={line} pathOptions={{ color, weight: 5, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }} />
      {played.length > 1 && <Polyline positions={played} pathOptions={{ color: '#0f2147', weight: 5, opacity: 0.85, lineCap: 'round' }} />}
      <Marker position={line[0]} icon={flagIcon('start')}>
        <Tooltip direction="top" offset={[6, -30]}>
          Polazak
        </Tooltip>
      </Marker>
      <Marker position={line[line.length - 1]} icon={flagIcon('end')}>
        <Tooltip direction="top" offset={[6, -30]}>
          Dolazak
        </Tooltip>
      </Marker>
      {showEvents &&
        events
          .filter((e) => !eventTypes || eventTypes.includes(e.type))
          .map((e) => (
            <Marker key={e.id} position={[e.lat, e.lng]} icon={eventIcon(e.type, highlightEventId === e.id)} zIndexOffset={highlightEventId === e.id ? 900 : 300} eventHandlers={{ click: () => onEventClick?.(e) }}>
              <Popup minWidth={240}>
                <EventPopup e={e} />
              </Popup>
            </Marker>
          ))}
      {pos && <Marker position={[pos.lat, pos.lng]} icon={vehicleIcon(vehicleType, 'moving', pos.heading, { selected: true })} zIndexOffset={2000} />}
    </>
  );
}

export function EventPopup({ e }: { e: DrivingEvent }) {
  const m = EVENT_META[e.type];
  const outside = useOutsideWork()(e);
  return (
    <div className="p-3.5">
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg text-white" style={{ background: m.color }}>
          <m.icon size={15} />
        </div>
        <div>
          <div className="text-sm font-semibold text-primary">{m.label}</div>
          <div className="text-xs text-slate-500">{fmtDateTime(e.timestamp)}</div>
        </div>
      </div>
      <p className="mt-2.5 text-xs leading-relaxed text-tertiary">{e.description}</p>
      {outside && <p className="mt-1.5 text-xs font-semibold text-warning-primary">Van radnog vremena vozača</p>}
      <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2 text-center dark:bg-slate-800">
        <div>
          <div className="text-xs uppercase text-slate-400">Vrednost</div>
          <div className="text-xs font-semibold">{e.unit ? `${fmtNum(e.value, e.unit === 'g' ? 2 : e.unit === 'L' ? 1 : 0)} ${e.unit}` : '—'}</div>
        </div>
        <div>
          <div className="text-xs uppercase text-slate-400">Prag</div>
          <div className="text-xs font-semibold">{e.threshold ? `${fmtNum(e.threshold, e.unit === 'g' ? 2 : 0)} ${e.unit}` : '—'}</div>
        </div>
        <div>
          <div className="text-xs uppercase text-slate-400">Ozbiljnost</div>
          <div className="text-xs font-semibold">{SEVERITY_LABELS[e.severity]}</div>
        </div>
      </div>
      <div className="mt-2 font-mono text-xs text-slate-400">
        GPS {e.lat.toFixed(5)}, {e.lng.toFixed(5)}
      </div>
    </div>
  );
}

export function GhostRoutes({ routeIds, onClick, activeId }: { routeIds: string[]; onClick?: (id: string) => void; activeId?: string | null }) {
  return (
    <>
      {routeIds.map((id, i) => {
        const pts = ROUTE_POINTS[id];
        if (!pts || id === activeId) return null;
        const color = ['#2b7fff', '#8b5cf6', '#f59e0b', '#10b981', '#ec4899', '#06b6d4'][i % 6];
        return (
          <Polyline
            key={id}
            positions={pts.map((p) => [p[1], p[2]] as LatLng)}
            pathOptions={{ color, weight: 4, opacity: 0.55, dashArray: '1 7', lineCap: 'round' }}
            eventHandlers={{ click: () => onClick?.(id) }}
          />
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------- geofences & misc

const countCache = new Map<string, L.DivIcon>();
function countIcon(n: number, color: string) {
  const key = `${n}|${color}`;
  const hit = countCache.get(key);
  if (hit) return hit;
  const html = `<div style="display:inline-flex;align-items:center;gap:3px;transform:translate(-50%,-50%);white-space:nowrap;border-radius:999px;background:${color};color:white;padding:2px 8px 2px 6px;font-size:12px;font-weight:700;line-height:18px;border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,.3)"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>${n}</div>`;
  const icon = L.divIcon({ html, className: 'plain-marker', iconSize: [0, 0], iconAnchor: [0, 0] });
  countCache.set(key, icon);
  return icon;
}

export function GeofenceLayer({ geofences, onClick, activeId, labels = true, counts }: { geofences: Geofence[]; onClick?: (g: Geofence) => void; activeId?: string | null; labels?: boolean; counts?: Record<string, number> }) {
  return (
    <>
      {geofences.map((g) => {
        const c = GEOFENCE_META[g.type].color;
        const active = activeId === g.id;
        return (
          <Polygon
            key={g.id}
            positions={g.polygon}
            pathOptions={{ color: c, weight: active ? 3 : 1.6, fillColor: c, fillOpacity: active ? 0.28 : 0.13, dashArray: g.type === 'restricted' ? '6 4' : undefined }}
            eventHandlers={{ click: () => onClick?.(g) }}
          >
            {labels && (
              <Tooltip direction="center" opacity={0.95}>
                {g.name}{counts ? ` · ${counts[g.id] ?? 0} vozila u zoni` : ''}
              </Tooltip>
            )}
          </Polygon>
        );
      })}
      {counts &&
        geofences
          .filter((g) => (counts[g.id] ?? 0) > 0 && g.polygon.length >= 3)
          .map((g) => <Marker key={`n-${g.id}`} position={centroid(g.polygon)} icon={countIcon(counts[g.id], GEOFENCE_META[g.type].color)} zIndexOffset={600} eventHandlers={{ click: () => onClick?.(g) }} />)}
    </>
  );
}

export function HighlightPoint({ lat, lng, label, radiusKm }: { lat: number; lng: number; label?: string; radiusKm?: number }) {
  return (
    <>
      {radiusKm && <Circle center={[lat, lng]} radius={radiusKm * 1000} pathOptions={{ color: '#2b7fff', weight: 1.5, fillOpacity: 0.08, dashArray: '4 4' }} />}
      <Marker position={[lat, lng]} icon={pinIcon()} zIndexOffset={3000}>
        {label && (
          <Tooltip direction="top" offset={[0, -14]} permanent>
            {label}
          </Tooltip>
        )}
      </Marker>
    </>
  );
}

export function PointMarker({ lat, lng, color, label, onClick }: { lat: number; lng: number; color: string; label?: string; onClick?: () => void }) {
  return (
    <Marker position={[lat, lng]} icon={dotIcon(color, 16)} eventHandlers={{ click: () => onClick?.() }}>
      {label && <Tooltip direction="top" offset={[0, -8]}>{label}</Tooltip>}
    </Marker>
  );
}

export const speedFmt = fmtKmh;
