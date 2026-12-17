import { useRef, type KeyboardEvent } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { btnSecondarySm, field } from '../../shared/ui/controls';
import { FilterSelect } from '../../shared/ui/FilterSelect';
import type { FacilityResponse } from '../../services/api/geoApi';
import {
  QUEUES,
  solLabel,
  movementRows,
  searchMovements,
  type MovementRow,
  type QueueKey,
  type MovementQueue,
} from './model';

export function PendingMovements({
  rows,
  facilities,
  facilityId,
  onFacility,
  active,
  onTab,
  search,
  onSearch,
  refreshing,
  hasLoaded,
  error,
  partial,
  facilitiesError,
  onRefresh,
  onChoose,
}: {
  rows: Record<QueueKey, MovementRow[]>;
  facilities: FacilityResponse[];
  facilityId: string;
  onFacility(id: string): void;
  active: QueueKey;
  onTab(key: QueueKey): void;
  search: string;
  onSearch(value: string): void;
  refreshing: boolean;
  hasLoaded: boolean;
  error: string;
  partial: boolean;
  facilitiesError: string;
  onRefresh(): void;
  onChoose(row: MovementRow, queue: MovementQueue): void;
}) {
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const queue = QUEUES.find((q) => q.status === active)!;
  const scoped = movementRows(rows[active], facilityId);
  const visible = searchMovements(scoped, search);
  const counts = QUEUES.map(
    (q) => movementRows(rows[q.status], facilityId).length,
  );
  const total = counts.reduce((sum, count) => sum + count, 0);
  const keyTab = (event: KeyboardEvent, index: number) => {
    const next =
      event.key === 'ArrowRight'
        ? (index + 1) % QUEUES.length
        : event.key === 'ArrowLeft'
          ? (index + QUEUES.length - 1) % QUEUES.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? QUEUES.length - 1
              : -1;
    if (next < 0) return;
    event.preventDefault();
    onTab(QUEUES[next].status);
    tabRefs.current[next]?.focus();
  };
  return (
    <section
      className="handoff-inbox"
      aria-labelledby="handoff-movements-title"
    >
      <header className="handoff-inbox-heading">
        <h2
          id="handoff-movements-title"
          className="text-base font-semibold text-ink"
        >
          Movimientos pendientes
        </h2>
        <span className="text-xs text-subtle">
          {hasLoaded
            ? `${total} ${partial ? 'cargados' : total === 1 ? 'pendiente' : 'pendientes'}${error ? ' · última consulta' : ''}`
            : 'Consultando…'}
        </span>
      </header>
      <div
        className="handoff-tabs"
        role="tablist"
        aria-label="Tipos de movimiento"
      >
        {QUEUES.map((q, index) => (
          <button
            key={q.status}
            ref={(node) => {
              tabRefs.current[index] = node;
            }}
            id={`handoff-tab-${q.status}`}
            type="button"
            role="tab"
            aria-selected={active === q.status}
            aria-controls="handoff-movement-panel"
            tabIndex={active === q.status ? 0 : -1}
            onKeyDown={(e) => keyTab(e, index)}
            onClick={() => onTab(q.status)}
          >
            {q.title} <span>({hasLoaded ? counts[index] : '—'})</span>
          </button>
        ))}
      </div>
      <div className="handoff-toolbar">
        <div className="relative w-full max-w-md min-w-0">
          <label className="sr-only" htmlFor="handoff-search">
            Buscar solicitud o cliente
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-3 size-4 text-subtle"
          />
          <input
            id="handoff-search"
            type="search"
            className={`${field} !mt-0 !pl-9`}
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Buscar solicitud o cliente…"
          />
        </div>
        <FilterSelect label="Sede" value={facilityId} onChange={onFacility}>
          <option value="">Todas mis sedes</option>
          {facilities.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </FilterSelect>
        <button
          type="button"
          disabled={refreshing}
          className={btnSecondarySm}
          onClick={onRefresh}
        >
          <RefreshCw
            aria-hidden="true"
            className={`size-4 ${refreshing ? 'animate-spin' : ''}`}
          />
          {refreshing ? 'Actualizando…' : 'Actualizar'}
        </button>
      </div>
      {facilitiesError && (
        <p className="px-5 pb-3 text-xs text-amber-800">
          {facilitiesError} Los movimientos conservan el alcance autorizado por
          el servidor.
        </p>
      )}
      {partial && (
        <p className="px-5 pb-3 text-xs text-subtle">
          Se muestran hasta 100 movimientos por etapa. La búsqueda, los
          contadores y el filtro de sede se aplican a los movimientos cargados.
        </p>
      )}
      {error && (
        <div role="alert" className="handoff-load-error">
          <p className="font-semibold">
            No se pudieron consultar los movimientos.
          </p>
          <p>
            {error}{' '}
            {hasLoaded
              ? 'Los datos visibles corresponden a la última consulta.'
              : 'Intenta actualizar nuevamente la bandeja.'}
          </p>
          <button
            type="button"
            disabled={refreshing}
            className={`${btnSecondarySm} mt-3`}
            onClick={onRefresh}
          >
            Reintentar
          </button>
        </div>
      )}
      <div
        id="handoff-movement-panel"
        role="tabpanel"
        aria-labelledby={`handoff-tab-${active}`}
        tabIndex={0}
        className="focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
        aria-busy={refreshing}
      >
        <p className="px-5 py-3 text-xs text-subtle">{queue.hint}</p>
        {!hasLoaded ? (
          !error && (
            <p role="status" className="handoff-empty">
              Cargando movimientos pendientes…
            </p>
          )
        ) : !scoped.length ? (
          <div className="handoff-empty">
            <p className="font-semibold text-ink">{queue.empty}</p>
            <p>{queue.emptyHint}</p>
          </div>
        ) : !visible.length ? (
          <div className="handoff-empty" role="status">
            <p className="font-semibold text-ink">
              No se encontraron solicitudes.
            </p>
            <p>Prueba con otro identificador o nombre.</p>
          </div>
        ) : (
          <table className="handoff-table">
            <caption className="sr-only">
              {queue.title}: movimientos pendientes
            </caption>
            <thead>
              <tr>
                <th>Solicitud</th>
                <th>Cliente</th>
                <th>Sede</th>
                <th className="text-right">Acción</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={row.id}>
                  <td data-label="Solicitud">
                    <strong className="font-mono text-xs font-semibold text-primary">
                      {solLabel(row)}
                    </strong>
                  </td>
                  <td data-label="Cliente">
                    {row.customer?.user?.name ?? 'Cliente'}
                  </td>
                  <td data-label="Sede">
                    {facilities.find((f) => f.id === row.facilityId)?.name ??
                      'Sede no disponible'}
                  </td>
                  <td className="handoff-row-action">
                    <button
                      type="button"
                      className={btnSecondarySm}
                      disabled={refreshing || !!error}
                      aria-label={`${queue.action} ${solLabel(row)}`}
                      onClick={() => onChoose(row, queue)}
                    >
                      {queue.action}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {hasLoaded && (
          <p role="status" className="handoff-results">
            Mostrando {visible.length} de {scoped.length}{' '}
            {partial
              ? 'movimientos cargados'
              : scoped.length === 1
                ? 'movimiento pendiente'
                : 'movimientos pendientes'}
            {refreshing ? ' · Actualizando…' : ''}
          </p>
        )}
      </div>
    </section>
  );
}
