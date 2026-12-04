import L from 'leaflet';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Flag, FlagTriangleRight, type LucideIcon } from 'lucide-react';
import { EVENT_META, VEHICLE_STATE_META, VEHICLE_TYPE_ICONS } from '@/lib/labels';
import type { EventType, VehicleLive, VehicleType } from '@/types';

const svgCache = new Map<string, string>();
export function iconSvg(Icon: LucideIcon, size = 16, stroke = 2.2, color = 'currentColor') {
  const k = `${Icon.displayName}-${size}-${stroke}-${color}`;
  if (!svgCache.has(k)) svgCache.set(k, renderToStaticMarkup(createElement(Icon, { size, strokeWidth: stroke, color })));
  return svgCache.get(k)!;
}

const vCache = new Map<string, L.DivIcon>();
export function vehicleIcon(type: VehicleType, state: VehicleLive['state'], heading: number, opts: { selected?: boolean; label?: string; dim?: boolean } = {}) {
  const h = Math.round(heading / 8) * 8;
  const key = `${type}|${state}|${state === 'moving' ? h : 0}|${opts.selected}|${opts.label}|${opts.dim}`;
  const hit = vCache.get(key);
  if (hit) return hit;
  const color = VEHICLE_STATE_META[state].color;
  const moving = state === 'moving';
  const size = opts.selected ? 42 : 36;
  const html = `
  <div style="width:${size}px;height:${size}px;position:relative;opacity:${opts.dim ? 0.55 : 1}">
    ${moving ? `<div style="position:absolute;inset:0;transform:rotate(${h}deg)"><svg width="${size}" height="${size}" viewBox="0 0 36 36" style="position:absolute;inset:0"><path d="M18 0 L23 7 L13 7 Z" fill="${color}" stroke="white" stroke-width="1.2"/></svg></div>` : ''}
    ${opts.selected ? `<div class="pulse-ring" style="position:absolute;inset:4px;border-radius:999px;background:${color};opacity:.35"></div>` : ''}
    <div style="position:absolute;inset:${moving ? 6 : 5}px;border-radius:${moving ? '999px' : '10px'};background:${color};border:2.5px solid white;box-shadow:0 3px 10px rgba(15,33,71,.35);display:flex;align-items:center;justify-content:center;color:white">
      ${iconSvg(VEHICLE_TYPE_ICONS[type], opts.selected ? 17 : 15, 2.3)}
    </div>
    ${opts.label ? `<div style="position:absolute;left:50%;top:100%;transform:translateX(-50%);margin-top:1px;white-space:nowrap;border-radius:5px;background:white;color:#0f2147;padding:0 4px;font-size:10px;font-weight:700;line-height:15px;box-shadow:0 1px 4px rgba(15,33,71,.25)">${opts.label}</div>` : ''}
  </div>`;
  const icon = L.divIcon({ html, className: 'vehicle-marker', iconSize: [size, size], iconAnchor: [size / 2, size / 2], popupAnchor: [0, -size / 2] });
  vCache.set(key, icon);
  return icon;
}

const eCache = new Map<string, L.DivIcon>();
export function eventIcon(type: EventType, active = false) {
  const key = `${type}|${active}`;
  const hit = eCache.get(key);
  if (hit) return hit;
  const m = EVENT_META[type];
  const s = active ? 30 : 24;
  const html = `<div style="width:${s}px;height:${s}px;border-radius:8px;background:${m.color};border:2px solid white;box-shadow:0 2px 8px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;color:white;transform:rotate(0)">${iconSvg(m.icon, active ? 16 : 13, 2.4)}</div>`;
  const icon = L.divIcon({ html, className: 'event-marker', iconSize: [s, s], iconAnchor: [s / 2, s / 2] });
  eCache.set(key, icon);
  return icon;
}

export function flagIcon(kind: 'start' | 'end') {
  const color = kind === 'start' ? '#16a34a' : '#dc2626';
  const html = `<div style="position:relative;width:30px;height:38px"><div style="position:absolute;left:3px;top:0;width:24px;height:24px;border-radius:999px 999px 999px 0;transform:rotate(-45deg);background:${color};border:2.5px solid white;box-shadow:0 3px 8px rgba(0,0,0,.3)"></div><div style="position:absolute;left:8px;top:5px;color:white">${iconSvg(kind === 'start' ? Flag : FlagTriangleRight, 13, 2.6)}</div></div>`;
  return L.divIcon({ html, className: 'plain-marker', iconSize: [30, 38], iconAnchor: [9, 32] });
}

export function dotIcon(color: string, size = 14) {
  return L.divIcon({
    html: `<div style="width:${size}px;height:${size}px;border-radius:999px;background:${color};border:2.5px solid white;box-shadow:0 1px 5px rgba(0,0,0,.35)"></div>`,
    className: 'plain-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export function pinIcon(color = '#2b7fff') {
  return L.divIcon({
    html: `<div style="position:relative;width:34px;height:34px"><div class="pulse-ring" style="position:absolute;inset:0;border-radius:999px;background:${color}"></div><div style="position:absolute;inset:9px;border-radius:999px;background:${color};border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,.35)"></div></div>`,
    className: 'plain-marker',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

export function vertexIcon(active = false) {
  const s = active ? 16 : 13;
  return L.divIcon({
    html: `<div style="width:${s}px;height:${s}px;border-radius:4px;background:white;border:2.5px solid #2b7fff;box-shadow:0 1px 4px rgba(0,0,0,.3);cursor:move"></div>`,
    className: 'plain-marker',
    iconSize: [s, s],
    iconAnchor: [s / 2, s / 2],
  });
}
