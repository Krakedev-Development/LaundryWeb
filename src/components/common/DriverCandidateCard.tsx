import type { Driver } from '../../types';
import type { DriverCandidate } from '../../services/geo/DispatchService';
import './driverCandidate.css';
import {
  formatArrival,
  formatDistance,
} from '../../shared/logisticsPresentation';

const statusLabel = {
  AVAILABLE: 'Disponible',
  ON_SERVICE: 'En servicio',
  BREAK: 'En pausa',
  OFFLINE: 'Desconectado',
};
export function DriverCandidateCard({
  driver,
  candidate,
  recommended,
  selected,
  disabled = false,
  onSelect,
  destination = 'recogida',
  showEstimates = true,
}: {
  driver: Pick<
    Driver,
    'id' | 'name' | 'status' | 'facilityName' | 'activeOrders'
  >;
  candidate: Partial<DriverCandidate>;
  recommended: boolean;
  selected: boolean;
  disabled?: boolean;
  onSelect(): void;
  destination?: 'recogida' | 'entrega';
  showEstimates?: boolean;
}) {
  const max = candidate.maxOrders;
  const load = candidate.activeStopsCount ?? driver.activeOrders;
  const validLoad = Number.isFinite(load) && load >= 0;
  const validMax = max != null && Number.isFinite(max) && max > 0;
  const reasons = (candidate.reasons ?? []).filter(
    (reason) => !/^Carga \d/.test(reason) && !/^Disponible · a /.test(reason),
  );
  return (
    <article className={`dispatch-driver ${selected ? 'is-selected' : ''}`}>
      <label className="dispatch-driver-choice">
        <span className="flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-sky-50 to-sky-100 text-xs font-semibold text-primary"
          >
            {driver.name
              .trim()
              .split(/\s+/)
              .map((n) => n[0])
              .slice(0, 2)
              .join('')}
          </span>
          <span className="min-w-0 flex-1">
            <strong className="block text-sm text-ink">{driver.name}</strong>
            <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-subtle">
              <span>{statusLabel[driver.status]}</span>
              {recommended && (
                <span className="text-[10px] font-medium text-emerald-700">
                  Recomendado por el sistema
                </span>
              )}
            </span>
          </span>
          <input
            type="radio"
            name="dispatch-driver"
            aria-label={driver.name}
            checked={selected}
            onChange={onSelect}
            disabled={disabled}
            className="mt-1 size-4 shrink-0 accent-primary"
          />
        </span>
        <dl
          className={
            showEstimates ? 'dispatch-driver-metrics' : 'dispatch-driver-load'
          }
        >
          {showEstimates && (
            <>
              <div>
                <dt>Llegada estimada</dt>
                <dd>{formatArrival(candidate.etaSeconds)}</dd>
              </div>
              <div>
                <dt
                  aria-label={`Distancia estimada a ${destination}`}
                  title={`Distancia estimada a ${destination}`}
                >
                  Distancia a {destination}
                </dt>
                <dd>{formatDistance(candidate.distanceMeters)}</dd>
              </div>
            </>
          )}
          <div>
            <dt>Carga actual</dt>
            <dd>
              {validLoad
                ? `${load}${validMax ? `/${max}` : ' tramos'}`
                : 'Sin información'}
            </dd>
            {validLoad && validMax && (
              <progress
                className="mt-1 block h-1 w-full max-w-20 accent-primary"
                value={Math.min(load, max)}
                max={max}
                aria-label={`Carga de ${driver.name}: ${load} de ${max}`}
              />
            )}
          </div>
        </dl>
      </label>
      <details className="px-3 pb-2 text-xs text-subtle">
        <summary className="w-fit cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-primary">
          Detalles del chofer
        </summary>
        <div className="mt-2 space-y-1.5 leading-relaxed">
          <p>Sede: {driver.facilityName}</p>
          {showEstimates && (
            <p>
              Desvío adicional estimado:{' '}
              {formatDistance(candidate.detourMeters)}
            </p>
          )}
          {showEstimates &&
            (candidate.routeFit === 'GPS_PENDING' ? (
              <p>GPS pendiente. No hay una estimación de llegada disponible.</p>
            ) : (
              candidate.etaSeconds == null && (
                <p>No hay una estimación de llegada disponible.</p>
              )
            ))}
          {!validMax && <p>Capacidad máxima no informada.</p>}
          {reasons.map((reason, i) => (
            <p key={i}>{reason}</p>
          ))}
        </div>
      </details>
    </article>
  );
}
