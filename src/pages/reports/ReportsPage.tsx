import { useMemo } from 'react';
import { FileBarChart, Fuel, Map as MapIcon, MapPin, Route as RouteIcon, Siren, X } from 'lucide-react';
import { Button, MultiSelect, Tabs } from '@/components/ui';
import { FleetMap, FitBounds, GeofenceLayer, GhostRoutes, HighlightPoint, RouteLayer } from '@/components/map/FleetMap';
import { AddressSearchView, EventsView, FuelView, RoutesView, routeEvents, useFilteredRoutes, useSelectedRoute } from '@/components/tracking/ReportViews';
import { RouteDetails, RoutePlaybackBar } from '@/components/tracking/RouteDetails';
import { useLookups, useScope } from '@/hooks/useScope';
import { useUi } from '@/store/ui';
import { ROUTE_POINTS } from '@/lib/seed';
import type { LatLng } from '@/lib/geo';

export function ReportsPage() {
  const scope = useScope();
  const lk = useLookups();
  const ui = useUi();
  const route = useSelectedRoute();
  const filtered = useFilteredRoutes();
  const options = useMemo(
    () =>
      scope.vehicles
        .filter((v) => v.gpsDeviceId || filtered.some((r) => r.vehicleId === v.id))
        .map((v) => ({ value: v.id, label: v.registration, hint: lk.groups.get(v.groupId)?.name }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scope.vehicles, lk],
  );
  const ghostIds = ui.highlightRouteIds.length ? ui.highlightRouteIds : ui.reportTab === 'routes' ? filtered.slice(0, 40).map((r) => r.id) : [];
  const fitPoints = useMemo<LatLng[]>(() => {
    if (route) return [...(ROUTE_POINTS[route.id] ?? []).map((p) => [p[1], p[2]] as LatLng), ...routeEvents(route.id).filter((e) => e.type === 'toll_mismatch' || e.type === 'fuel_mismatch').map((e) => [e.lat, e.lng] as LatLng)];
    if (ui.highlightPoint && !ghostIds.length) return [[ui.highlightPoint.lat, ui.highlightPoint.lng]];
    return ghostIds.flatMap((id) => (ROUTE_POINTS[id] ?? []).filter((_, i) => i % 6 === 0).map((p) => [p[1], p[2]] as LatLng));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.id, ghostIds.join(','), ui.highlightPoint]);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-slate-200/80 bg-white px-4 pt-4 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-linear-to-br from-navy-700 to-navy-900 text-white">
              <FileBarChart size={19} />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-primary">Izveštaji</h1>
              <p className="text-xs text-slate-500">Istorija kretanja, događaji, gorivo i pretraga lokacija</p>
            </div>
          </div>
          <div className="flex flex-1 items-center gap-2 lg:ml-6">
            <MultiSelect options={options} value={ui.selectedVehicleIds} onChange={(v) => ui.setSelected(v)} placeholder={`Sva dostupna vozila (${scope.vehicles.length}) – izaberite za suženje…`} inputSize="sm" className="w-full max-w-2xl" />
            {ui.selectedVehicleIds.length > 0 && <Button size="sm" variant="ghost" icon={X} onClick={() => ui.setSelected([])}>Sva</Button>}
          </div>
        </div>
        <Tabs
          className="mt-3 border-b-0"
          value={ui.reportTab}
          onChange={(t) => ui.set({ reportTab: t, selectedRouteId: null, highlightRouteIds: [] })}
          tabs={[
            { id: 'routes', label: 'Istorija kretanja', icon: RouteIcon, count: filtered.length },
            { id: 'events', label: 'Događaji u vožnji', icon: Siren },
            { id: 'fuel', label: 'Gorivo i točenja', icon: Fuel },
            { id: 'search', label: 'Pretraga adrese', icon: MapPin },
          ]}
        />
      </div>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="min-h-[520px] min-w-0 flex-1 p-4 lg:min-h-0 lg:p-5">
          {route ? (
            <div className="thin-scroll mx-auto h-full max-w-3xl overflow-y-auto pr-1">
              <RouteDetails route={route} onBack={() => ui.selectRoute(null)} />
            </div>
          ) : (
            <>
              {ui.reportTab === 'routes' && <RoutesView />}
              {ui.reportTab === 'events' && <EventsView />}
              {ui.reportTab === 'fuel' && <FuelView />}
              {ui.reportTab === 'search' && <AddressSearchView />}
            </>
          )}
        </div>
        <div className="relative h-[420px] border-t border-secondary lg:h-auto lg:w-[42%] lg:border-l lg:border-t-0">
          <FleetMap
            toggles={['geofences', 'events', 'labels']}
            onFit={() => ui.fit()}
            overlay={
              <>
                <div className="pointer-events-none absolute left-3 top-3 z-500 rounded-xl bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-600 shadow-lg dark:bg-slate-900/95 dark:text-slate-300">
                  <MapIcon size={12} className="mr-1 inline" />
                  {route ? `Ruta ${lk.reg(route.vehicleId)}` : ghostIds.length ? `${ghostIds.length} ruta na mapi` : 'Izaberite rutu iz tabele'}
                </div>
                {route && (
                  <div className="pointer-events-none absolute inset-x-3 bottom-5 z-500 flex justify-center">
                    <RoutePlaybackBar route={route} />
                  </div>
                )}
              </>
            }
          >
            {ui.mapToggles.geofences && <GeofenceLayer geofences={scope.geofences} labels={ui.mapToggles.labels} />}
            <GhostRoutes routeIds={ghostIds} activeId={route?.id} onClick={(id) => ui.selectRoute(id)} />
            {route && (
              <RouteLayer
                routeId={route.id}
                events={routeEvents(route.id)}
                showEvents={ui.mapToggles.events}
                eventTypes={ui.mapEventTypes}
                cursor={ui.cursor}
                vehicleType={lk.vehicles.get(route.vehicleId)?.type}
                highlightEventId={ui.highlightEventId}
              />
            )}
            {ui.highlightPoint && <HighlightPoint {...ui.highlightPoint} />}
            <FitBounds points={fitPoints} nonce={`${route?.id}|${ghostIds.length}|${ghostIds[0]}|${ui.fitNonce}|${ui.highlightPoint?.lat}`} maxZoom={14} />
          </FleetMap>
        </div>
      </div>
    </div>
  );
}
