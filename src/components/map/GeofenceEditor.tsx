import { useEffect, useState } from 'react';
import { Marker, Polygon, Polyline, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { PenLine, Trash2, Undo2, MousePointer2 } from 'lucide-react';
import { FleetMap, GeofenceLayer } from './FleetMap';
import { vertexIcon } from './icons';
import { Button, cn } from '@/components/ui';
import { polygonAreaKm2, centroid, type LatLng } from '@/lib/geo';
import { fmtNum } from '@/lib/format';
import type { Geofence } from '@/types';

const midIcon = L.divIcon({ html: '<div style="width:10px;height:10px;border-radius:99px;background:#2b7fff;opacity:.55;border:2px solid white"></div>', className: 'plain-marker', iconSize: [10, 10], iconAnchor: [5, 5] });

function Editor({ points, onChange, drawing, color }: { points: LatLng[]; onChange: (p: LatLng[]) => void; drawing: boolean; color: string }) {
  const [hover, setHover] = useState<LatLng | null>(null);
  useMapEvents({
    click(e) {
      if (drawing) onChange([...points, [Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))]]);
    },
    mousemove(e) {
      if (drawing) setHover([e.latlng.lat, e.latlng.lng]);
    },
    mouseout() {
      setHover(null);
    },
  });
  const map = useMap();
  useEffect(() => {
    map.getContainer().style.cursor = drawing ? 'crosshair' : '';
  }, [drawing, map]);
  return (
    <>
      {points.length >= 3 && <Polygon positions={points} pathOptions={{ color, fillColor: color, fillOpacity: 0.22, weight: 2.5 }} />}
      {points.length > 0 && points.length < 3 && <Polyline positions={points} pathOptions={{ color, weight: 2.5 }} />}
      {drawing && hover && points.length > 0 && <Polyline positions={[points[points.length - 1], hover, ...(points.length > 1 ? [points[0]] : [])]} pathOptions={{ color, weight: 1.5, dashArray: '4 4' }} />}
      {points.map((p, i) => (
        <Marker
          key={`v${i}-${p[0]}-${p[1]}`}
          position={p}
          icon={vertexIcon(i === 0)}
          draggable
          eventHandlers={{
            dragend: (e) => {
              const ll = (e.target as L.Marker).getLatLng();
              onChange(points.map((x, j) => (j === i ? [Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6))] : x)));
            },
            contextmenu: () => onChange(points.filter((_, j) => j !== i)),
            dblclick: () => onChange(points.filter((_, j) => j !== i)),
          }}
        />
      ))}
      {!drawing &&
        points.length >= 3 &&
        points.map((p, i) => {
          const n = points[(i + 1) % points.length];
          const mid: LatLng = [(p[0] + n[0]) / 2, (p[1] + n[1]) / 2];
          return <Marker key={`m${i}`} position={mid} icon={midIcon} eventHandlers={{ click: () => onChange([...points.slice(0, i + 1), mid, ...points.slice(i + 1)]) }} />;
        })}
    </>
  );
}

function FitOnce({ points, nonce }: { points: LatLng[]; nonce: string }) {
  const map = useMap();
  useEffect(() => {
    if (points.length >= 2) map.fitBounds(L.latLngBounds(points), { padding: [60, 60], maxZoom: 17 });
    else if (points.length === 1) map.setView(points[0], 16);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);
  return null;
}

export function GeofenceEditor({
  value,
  onChange,
  color = '#2b7fff',
  others = [],
  className,
  fitKey,
  initialCenter,
}: {
  value: LatLng[];
  onChange: (p: LatLng[]) => void;
  color?: string;
  others?: Geofence[];
  className?: string;
  fitKey: string;
  initialCenter?: LatLng;
}) {
  const [drawing, setDrawing] = useState(value.length === 0);
  useEffect(() => setDrawing(value.length === 0), [fitKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const area = polygonAreaKm2(value);
  return (
    <div className={cn('relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700', className)}>
      <FleetMap controls center={initialCenter ?? (value.length ? centroid(value) : [45.8152, 19.6318])} zoom={value.length ? 15 : 13} toggles={[]}>
        <GeofenceLayer geofences={others} />
        <Editor points={value} onChange={onChange} drawing={drawing} color={color} />
        <FitOnce points={value} nonce={fitKey} />
      </FleetMap>
      <div className="absolute left-3 top-3 z-[500] flex flex-wrap gap-1.5">
        <Button size="sm" variant={drawing ? 'primary' : 'outline'} icon={drawing ? PenLine : MousePointer2} onClick={() => setDrawing(!drawing)} className="shadow-panel">
          {drawing ? 'Crtanje: klik dodaje tačku' : 'Nastavi crtanje'}
        </Button>
        <Button size="sm" variant="outline" icon={Undo2} disabled={!value.length} onClick={() => onChange(value.slice(0, -1))} className="shadow-panel">
          Poništi tačku
        </Button>
        <Button size="sm" variant="outline" icon={Trash2} disabled={!value.length} onClick={() => { onChange([]); setDrawing(true); }} className="shadow-panel">
          Obriši
        </Button>
        {drawing && value.length >= 3 && (
          <Button size="sm" variant="success" onClick={() => setDrawing(false)} className="shadow-panel">
            Završi poligon
          </Button>
        )}
      </div>
      <div className="absolute bottom-3 left-3 z-[500] rounded-lg bg-white/95 px-2.5 py-1.5 text-[11px] text-slate-600 shadow-panel dark:bg-slate-900/95 dark:text-slate-300">
        {value.length} tačaka{value.length >= 3 && ` · površina ${area < 1 ? `${fmtNum(area * 1e6, 0)} m²` : `${fmtNum(area, 2)} km²`}`} · prevucite tačku za izmenu · desni klik briše tačku · klik na sredinu ivice dodaje tačku
      </div>
    </div>
  );
}
