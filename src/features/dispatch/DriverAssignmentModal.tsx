import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, RotateCcw } from 'lucide-react';
import { Modal } from '../../shared/ui/Modal';
import {
  btnPrimary,
  btnSecondary,
  btnSecondarySm,
} from '../../shared/ui/controls';
import { useApp } from '../../context/AppContext';
import { BaseMap } from '../../components/maps/BaseMap';
import { useDriverCandidates } from '../../components/maps/useDriverCandidates';
import { DriverCandidateCard } from '../../components/common/DriverCandidateCard';
import { isLocationStale } from '../../services/geo/DispatchService';
import { routingService } from '../../services/geo';
import {
  validCoordinates,
  type Coordinates,
  type RouteSummary,
} from '../../services/geo/geo.types';
import {
  assignDriver,
  mapBackendOrderToOrder,
} from '../../services/api/ordersApi';
import { ApiError } from '../../services/api/apiConfig';
import { storageService } from '../../services/storage';
import type { Order } from '../../types';
import {
  formatArrival,
  formatDistance,
  pickupSchedule,
  priorityLabel,
} from './presentation';

const usablePoint = (p: Coordinates | undefined): p is Coordinates =>
  !!p && validCoordinates(p) && (p.lat !== 0 || p.lng !== 0);
const metric = (n: number | null | undefined) =>
  n != null && Number.isFinite(n) && n >= 0 ? n : Infinity;

export function DriverAssignmentModal({
  order,
  available,
  queueReady,
  refreshing,
  revision,
  onRefresh,
  onClose,
  onAssigned,
}: {
  order: Order;
  available: boolean;
  queueReady: boolean;
  refreshing: boolean;
  revision: number;
  onRefresh(): Promise<void>;
  onClose(): void;
  onAssigned(order: Order): void;
}) {
  const { drivers, facilities, orders, customers, showToast } = useApp();
  const { candidates, excluded, loading, error } = useDriverCandidates(
    available ? order : undefined,
    'pickup',
    revision,
  );
  const [driverId, setDriverId] = useState('');
  const [sorting, setSorting] = useState('recommended');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [saveError, setSaveError] = useState('');
  const [selectionNotice, setSelectionNotice] = useState('');
  const [fitRouteKey, setFitRouteKey] = useState(0);
  const driver = drivers.find((d) => d.id === driverId);
  const selected = candidates.find((c) => c.driverId === driverId);
  const destination = usablePoint(order.pickupSource?.coordinates)
    ? order.pickupSource.coordinates
    : undefined;
  const facility = facilities.find((f) => f.id === order.facilityId);
  const hasGps =
    !!driver &&
    usablePoint(driver.location) &&
    !isLocationStale(driver.location.lastUpdated) &&
    (driver.location.reported ?? !driver.location.simulated) &&
    selected?.routeFit !== 'GPS_PENDING';
  const scope = `${order.id}:${driverId}:${driver?.location.lat}:${driver?.location.lng}:${destination?.lat}:${destination?.lng}`;
  const [routeResult, setRouteResult] = useState<{
    scope: string;
    route: RouteSummary | null;
    error: string;
  } | null>(null);
  const route =
    available && selected && hasGps && routeResult?.scope === scope
      ? routeResult.route
      : null;
  const routeError = routeResult?.scope === scope ? routeResult.error : '';
  useEffect(() => {
    if (!driverId || loading || refreshing) return;
    if (!selected || !available) {
      setSelectionNotice(
        excluded.find((d) => d.driverId === driverId)?.reasons.join(' · ') ||
          'La disponibilidad del chofer ha cambiado. Revisa los candidatos disponibles.',
      );
      setDriverId('');
    }
  }, [candidates, excluded, loading, refreshing, available, driverId]);
  useEffect(() => {
    setRouteResult(null);
    if (!available || !selected || !hasGps || !driver || !destination) return;
    const controller = new AbortController();
    routingService
      .getRoute(driver.location, destination, { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted)
          setRouteResult({
            scope,
            route: value?.simulated ? null : value,
            error: !value || value.simulated ? 'Recorrido no disponible.' : '',
          });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setRouteResult({
            scope,
            route: null,
            error: 'Recorrido no disponible.',
          });
      });
    return () => controller.abort();
  }, [scope, hasGps, !!selected, available]);
  const choose = (id: string) => {
    if (
      busy ||
      refreshing ||
      loading ||
      !available ||
      !queueReady ||
      !candidates.some((c) => c.driverId === id)
    )
      return;
    setDriverId(id);
    setSaveError('');
    setSelectionNotice('');
  };
  const canConfirm =
    !!selected?.eligible &&
    !!driver &&
    available &&
    queueReady &&
    !loading &&
    !refreshing &&
    !busy;
  const confirm = async () => {
    if (!canConfirm || !driverId || saving.current) return;
    saving.current = true;
    setBusy(true);
    setSaveError('');
    try {
      const updated = await assignDriver(order.id, {
        leg: 'INBOUND',
        driverId,
        expectedVersion: order.version ?? order.workflowVersion ?? 1,
      });
      const mapped = mapBackendOrderToOrder(
        updated,
        order,
        customers,
        facilities,
        drivers,
      );
      storageService.saveOrders(
        orders.some((o) => o.id === mapped.id)
          ? orders.map((o) => (o.id === mapped.id ? mapped : o))
          : [...orders, mapped],
      );
      showToast({
        type: 'success',
        title: 'Chofer de recogida asignado',
        message: `La solicitud ${order.trackingNumber || order.id} ya tiene chofer.`,
      });
      onAssigned(mapped);
    } catch (err) {
      setSaveError(
        err instanceof ApiError && err.status === 0
          ? 'No se pudo conectar con el servidor. La solicitud sigue sin chofer; intenta de nuevo.'
          : err instanceof Error
            ? err.message
            : 'No se pudo asignar el chofer.',
      );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const recommendedId = candidates[0]?.driverId;
  const sorted = [...candidates].sort((a, b) =>
    sorting === 'arrival'
      ? metric(a.etaSeconds) - metric(b.etaSeconds)
      : sorting === 'distance'
        ? metric(a.distanceMeters) - metric(b.distanceMeters)
        : sorting === 'load'
          ? metric(
              a.activeStopsCount ??
                drivers.find((d) => d.id === a.driverId)?.activeOrders,
            ) -
            metric(
              b.activeStopsCount ??
                drivers.find((d) => d.id === b.driverId)?.activeOrders,
            )
          : 0,
  );
  const close = () => {
    if (!saving.current) onClose();
  };
  return (
    <Modal
      title="Asignar chofer de recogida"
      description={`Solicitud ${order.trackingNumber || order.id}`}
      onClose={close}
      closeDisabled={busy}
      trapFocus
      respectReducedMotion
      className="dispatch-assignment-dialog"
      bodyClassName="dispatch-modal-body"
      footer={
        <>
          {saveError && (
            <p role="alert" className="mb-3 text-sm text-rose-700">
              {saveError}
            </p>
          )}
          <div className="dispatch-assignment-footer">
            <div aria-live="polite" className="min-w-0 text-xs text-subtle">
              {driver ? (
                <>
                  <span className="block">Chofer seleccionado</span>
                  <strong className="mt-1 block text-sm text-ink">
                    {driver.name}
                  </strong>
                  <span className="mt-1 block">
                    {order.trackingNumber || order.id} ·{' '}
                    {formatArrival(selected?.etaSeconds)} ·{' '}
                    {formatDistance(selected?.distanceMeters)}
                  </span>
                </>
              ) : (
                <p>Selecciona un chofer para continuar.</p>
              )}
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={close}
                disabled={busy}
                className={btnSecondary}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void confirm()}
                disabled={!canConfirm}
                className={btnPrimary}
              >
                {busy ? (
                  <>
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-4 animate-spin"
                    />
                    Asignando…
                  </>
                ) : (
                  'Confirmar asignación'
                )}
              </button>
            </div>
          </div>
        </>
      }
    >
      <dl className="dispatch-request-summary">
        <div>
          <dt>Cliente</dt>
          <dd>{order.customerName}</dd>
        </div>
        <div>
          <dt>Zona logística</dt>
          <dd>{order.zoneName}</dd>
        </div>
        <div>
          <dt>Recogida programada</dt>
          <dd>{pickupSchedule(order)}</dd>
        </div>
        <div>
          <dt>Prioridad</dt>
          <dd>{priorityLabel[order.priority] ?? 'Sin información'}</dd>
        </div>
        <div>
          <dt>Sede operativa</dt>
          <dd>{order.facilityName}</dd>
        </div>
        <div className="dispatch-summary-address">
          <dt>Dirección de recogida</dt>
          <dd>{order.pickupSource?.address || 'Sin dirección informada'}</dd>
        </div>
      </dl>
      {!available && (
        <p role="alert" className="dispatch-modal-notice">
          Esta solicitud ya no está pendiente de asignación. Revisa su estado
          antes de continuar.
        </p>
      )}
      {!queueReady && (
        <p role="alert" className="dispatch-modal-notice">
          No se pudo actualizar la cola. Actualiza la disponibilidad antes de
          confirmar.
        </p>
      )}
      {selectionNotice && (
        <p role="status" className="dispatch-modal-notice">
          {selectionNotice}
        </p>
      )}
      <div className="dispatch-assignment-content">
        <section className="dispatch-map-panel" aria-label="Ruta y ubicación">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink">Ruta y ubicación</h3>
            {route && (
              <button
                className="text-xs text-primary underline"
                onClick={() => setFitRouteKey((k) => k + 1)}
              >
                Ver ruta completa
              </button>
            )}
          </div>
          {!destination && (
            <p className="mb-2 text-xs text-amber-800">
              Ubicación de recogida no disponible. No se dispone de coordenadas
              informadas por el servidor.
            </p>
          )}
          {driver && !hasGps && (
            <p className="mb-2 text-xs text-amber-800">
              El chofer no tiene una ubicación GPS reciente. Recorrido no
              disponible.
            </p>
          )}
          {routeError && (
            <p role="status" className="mb-2 text-xs text-amber-800">
              {routeError}
            </p>
          )}
          <BaseMap
            compact
            route={route}
            fitRouteKey={fitRouteKey}
            center={
              destination ??
              (usablePoint(facility?.coordinates)
                ? facility.coordinates
                : undefined)
            }
            points={[
              ...(facility && usablePoint(facility.coordinates)
                ? [
                    {
                      id: `facility-${facility.id}`,
                      coordinates: facility.coordinates,
                      label: facility.name,
                      kind: 'facility' as const,
                    },
                  ]
                : []),
              ...(destination
                ? [
                    {
                      id: order.id,
                      coordinates: destination,
                      label: 'Recogida',
                      kind: 'pickup' as const,
                    },
                  ]
                : []),
              ...candidates.flatMap((c) => {
                const d = drivers.find((d) => d.id === c.driverId);
                return d &&
                  usablePoint(d.location) &&
                  !isLocationStale(d.location.lastUpdated) &&
                  (d.location.reported ?? !d.location.simulated) &&
                  c.routeFit !== 'GPS_PENDING'
                  ? [
                      {
                        id: d.id,
                        coordinates: d.location,
                        label: d.name,
                        kind: 'driver' as const,
                        selected: d.id === driverId,
                        status: d.status,
                      },
                    ]
                  : [];
              }),
            ]}
            onSelect={choose}
          />
        </section>
        <section
          className="dispatch-candidate-panel"
          aria-label="Choferes disponibles"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink">
              Choferes disponibles{!loading ? ` (${candidates.length})` : ''}
            </h3>
            <button
              className={btnSecondarySm}
              onClick={() => void onRefresh()}
              disabled={busy || refreshing}
              aria-label="Actualizar disponibilidad"
            >
              <RotateCcw
                aria-hidden="true"
                className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`}
              />
            </button>
          </div>
          <label className="mt-3 flex flex-wrap items-center gap-2 text-xs text-subtle">
            Ordenar choferes
            <select
              value={sorting}
              onChange={(e) => setSorting(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white p-2 text-xs text-ink"
            >
              <option value="recommended">Recomendación del sistema</option>
              <option value="arrival">Llegada estimada</option>
              <option value="distance">Distancia estimada</option>
              <option value="load">Carga actual</option>
            </select>
          </label>
          <div
            className="dispatch-candidate-list"
            aria-busy={loading || refreshing}
          >
            {(loading || refreshing) && (
              <p
                role="status"
                className="flex items-center gap-2 py-4 text-xs text-subtle"
              >
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
                Consultando choferes…
              </p>
            )}
            {error && (
              <div role="alert" className="py-4 text-xs text-rose-700">
                <p>{error}</p>
                <button
                  className={btnSecondarySm}
                  onClick={() => void onRefresh()}
                >
                  Reintentar candidatos
                </button>
              </div>
            )}
            {available &&
              !loading &&
              !refreshing &&
              !error &&
              !candidates.length && (
                <div className="py-6 text-sm text-subtle">
                  <p className="font-semibold text-ink">
                    Sin choferes disponibles
                  </p>
                  <p className="mt-1 text-xs">
                    No hay candidatos disponibles para esta recogida.
                  </p>
                  {!!excluded.length && (
                    <details className="mt-3 text-xs">
                      <summary className="cursor-pointer">
                        Motivos de exclusión
                      </summary>
                      {excluded.map((d) => (
                        <p key={d.driverId} className="mt-2">
                          {drivers.find((v) => v.id === d.driverId)?.name ??
                            'Chofer'}
                          : {d.reasons.join(' · ')}
                        </p>
                      ))}
                    </details>
                  )}
                </div>
              )}
            {sorted.map((c) => {
              const d = drivers.find((d) => d.id === c.driverId);
              return d ? (
                <DriverCandidateCard
                  key={c.driverId}
                  driver={d}
                  candidate={c}
                  selected={driverId === c.driverId}
                  recommended={recommendedId === c.driverId}
                  disabled={busy || refreshing || !queueReady}
                  onSelect={() => choose(c.driverId)}
                />
              ) : (
                <p key={c.driverId} className="py-3 text-xs text-subtle">
                  Información del chofer no disponible. Actualiza la
                  disponibilidad.
                </p>
              );
            })}
          </div>
        </section>
      </div>
    </Modal>
  );
}
