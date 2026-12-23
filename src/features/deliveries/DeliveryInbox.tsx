import { useRef, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RefreshCw, Search } from 'lucide-react';
import {
  DELIVERY_STATUS_LABEL,
  type DeliveryRow,
  type DeliveryServerStatus,
} from '../../services/api/deliveriesApi';
import type { BackendDriver } from '../../services/api/driversApi';
import { orderDetailHref } from '../../services/operationsLinks';
import {
  TablePagination,
  usePagination,
} from '../../shared/ui/TablePagination';
import { FilterSelect } from '../../shared/ui/FilterSelect';
import { btnPrimary, btnSecondarySm, field } from '../../shared/ui/controls';
import {
  canOpenAssignment,
  DELIVERY_VIEWS,
  filterDeliveryRows,
  matchesView,
  requiresDeliveryReschedule,
  type DeliveryView,
} from './presentation';
import { DeliverySchedule } from './DeliverySchedule';
import { DeliveryStatusBadge } from './DeliveryStatusBadge';

export type DeliveryFilters = {
  view: DeliveryView;
  status: 'ALL' | DeliveryServerStatus;
  driver: string;
  search: string;
};
export function DeliveryInbox({
  rows,
  drivers,
  filters,
  onFilters,
  refreshing,
  hasLoaded,
  error,
  scope,
  onRefresh,
  onAssign,
}: {
  rows: DeliveryRow[];
  drivers: BackendDriver[];
  filters: DeliveryFilters;
  onFilters(value: DeliveryFilters): void;
  refreshing: boolean;
  hasLoaded: boolean;
  error: string;
  scope: { partial: boolean; missingDetails: number };
  onRefresh(): void;
  onAssign(row: DeliveryRow): void;
}) {
  const navigate = useNavigate();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const filtered = filterDeliveryRows(
    rows,
    filters.view,
    filters.status,
    filters.driver,
    filters.search,
  );
  const pagination = usePagination(filtered, JSON.stringify(filters));
  const selectView = (view: DeliveryView) =>
    onFilters({
      ...filters,
      view,
      status:
        filters.status !== 'ALL' &&
        !matchesView({ status: filters.status, driverId: null }, view)
          ? 'ALL'
          : filters.status,
    });
  const selectStatus = (status: 'ALL' | DeliveryServerStatus) =>
    onFilters({
      ...filters,
      status,
      view:
        status !== 'ALL' &&
        !matchesView({ status, driverId: null }, filters.view)
          ? 'all'
          : filters.view,
    });
  const keyTab = (event: KeyboardEvent, index: number) => {
    const next =
      event.key === 'ArrowRight'
        ? (index + 1) % DELIVERY_VIEWS.length
        : event.key === 'ArrowLeft'
          ? (index + DELIVERY_VIEWS.length - 1) % DELIVERY_VIEWS.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? DELIVERY_VIEWS.length - 1
              : -1;
    if (next < 0) return;
    event.preventDefault();
    selectView(DELIVERY_VIEWS[next].id);
    tabs.current[next]?.focus();
  };
  const handoffs = (row: DeliveryRow) =>
    navigate('/operations/handoffs', {
      state: {
        handoffsView: {
          active: 'DELIVERY_ASSIGNED',
          facilityId: row.facilityId,
          search: row.trackingNumber,
        },
      },
    });
  return (
    <section className="delivery-inbox" aria-labelledby="delivery-inbox-title">
      <header className="delivery-inbox-heading">
        <h2
          id="delivery-inbox-title"
          className="text-base font-semibold text-ink"
        >
          Listado de entregas
        </h2>
        <span className="text-xs text-subtle">
          {hasLoaded
            ? `${filtered.length} ${filtered.length === 1 ? 'solicitud' : 'solicitudes'}${error ? ' · última consulta' : ''}`
            : 'Consultando…'}
        </span>
      </header>
      <div
        className="delivery-tabs"
        role="tablist"
        aria-label="Vistas de entregas"
      >
        {DELIVERY_VIEWS.map((view, index) => (
          <button
            key={view.id}
            id={`delivery-tab-${view.id}`}
            type="button"
            role="tab"
            ref={(node) => {
              tabs.current[index] = node;
            }}
            aria-selected={filters.view === view.id}
            aria-controls="delivery-results-panel"
            tabIndex={filters.view === view.id ? 0 : -1}
            onKeyDown={(event) => keyTab(event, index)}
            onClick={() => selectView(view.id)}
          >
            {view.label}
            <span className="ml-1 text-xs">
              (
              {hasLoaded
                ? rows.filter((row) => matchesView(row, view.id)).length
                : '—'}
              )
            </span>
          </button>
        ))}
      </div>
      <div className="delivery-toolbar">
        <div className="relative min-w-0">
          <label htmlFor="delivery-search" className="sr-only">
            Buscar entrega o cliente
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-3 size-4 text-subtle"
          />
          <input
            id="delivery-search"
            type="search"
            className={`${field} !mt-0 !pl-9`}
            placeholder="Buscar solicitud, cliente o dirección…"
            value={filters.search}
            onChange={(e) => onFilters({ ...filters, search: e.target.value })}
          />
        </div>
        <FilterSelect
          label="Filtrar por estado"
          value={filters.status}
          onChange={(value) => selectStatus(value as DeliveryFilters['status'])}
        >
          <option value="ALL">Todos los estados</option>
          {Object.entries(DELIVERY_STATUS_LABEL).map(([status, label]) => (
            <option key={status} value={status}>
              {label}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          label="Filtrar por chofer"
          value={filters.driver}
          onChange={(driver) => onFilters({ ...filters, driver })}
        >
          <option value="ALL">Todos los choferes</option>
          <option value="UNASSIGNED">Sin asignar</option>
          {drivers.map((driver) => (
            <option key={driver.id} value={driver.id}>
              {driver.name}
            </option>
          ))}
        </FilterSelect>
        <button
          type="button"
          className={btnSecondarySm}
          onClick={onRefresh}
          disabled={refreshing}
        >
          <RefreshCw
            aria-hidden="true"
            className={`size-4 ${refreshing ? 'animate-spin' : ''}`}
          />
          {refreshing ? 'Actualizando…' : 'Actualizar'}
        </button>
      </div>
      {(scope.partial || !!scope.missingDetails) && (
        <p className="px-5 pb-3 text-xs text-amber-800">
          {scope.partial
            ? 'La consulta carga hasta 100 solicitudes por estado. '
            : ''}
          {scope.missingDetails
            ? `${scope.missingDetails} detalles no estuvieron disponibles. `
            : ''}
          La búsqueda, las cifras y la paginación corresponden a las entregas
          cargadas.
        </p>
      )}
      {error && (
        <div role="alert" className="delivery-load-error">
          <p className="font-semibold">No se pudieron cargar las entregas.</p>
          <p>
            {error}{' '}
            {hasLoaded
              ? 'Los datos visibles corresponden a la última consulta.'
              : ''}
          </p>
          <button
            type="button"
            className={`${btnSecondarySm} mt-3`}
            onClick={onRefresh}
            disabled={refreshing}
          >
            Reintentar
          </button>
        </div>
      )}
      <div
        id="delivery-results-panel"
        role="tabpanel"
        aria-labelledby={`delivery-tab-${filters.view}`}
        aria-busy={refreshing}
        tabIndex={0}
        className="focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
      >
        {!hasLoaded ? (
          !error && (
            <p role="status" className="delivery-empty">
              Cargando entregas del servidor…
            </p>
          )
        ) : !rows.length ? (
          <div className="delivery-empty">
            <p className="font-semibold text-ink">Sin entregas a domicilio</p>
            <p>No hay entregas a domicilio en estas etapas.</p>
          </div>
        ) : !filtered.length ? (
          <div className="delivery-empty" role="status">
            <p className="font-semibold text-ink">
              No se encontraron entregas.
            </p>
            <p>Prueba otra vista o ajusta la búsqueda y los filtros.</p>
          </div>
        ) : (
          <>
            <table className="delivery-table">
              <caption className="sr-only">
                Entregas a domicilio de la vista seleccionada
              </caption>
              <thead>
                <tr>
                  <th>Solicitud / Cliente</th>
                  <th>Programación</th>
                  <th>Chofer</th>
                  <th>Estado</th>
                  <th className="text-right">Acción</th>
                </tr>
              </thead>
              <tbody>
                {pagination.rows.map((row) => (
                  <tr key={row.id}>
                    <td data-label="Solicitud / Cliente">
                      <strong className="block font-mono text-xs font-semibold text-primary">
                        {row.trackingNumber}
                      </strong>
                      <span className="mt-1 block text-sm font-medium text-ink">
                        {row.customerName}
                      </span>
                      {row.addressText && (
                        <span
                          className="mt-1 block text-xs text-subtle"
                          title={row.addressText}
                        >
                          {row.addressText}
                        </span>
                      )}
                    </td>
                    <td data-label="Programación">
                      <DeliverySchedule row={row} />
                    </td>
                    <td data-label="Chofer" className="text-xs text-ink">
                      {row.driverName ||
                        (row.driverId ? 'Nombre no disponible' : 'Sin asignar')}
                    </td>
                    <td data-label="Estado">
                      <DeliveryStatusBadge status={row.status} />
                    </td>
                    <td className="delivery-row-action">
                      {requiresDeliveryReschedule(row) || (row.status === 'READY_FOR_DELIVERY' && !row.slotId) ? (
                        <Link
                          className={btnSecondarySm}
                          to={orderDetailHref(row.id, 'operation')}
                        >
                          Gestionar horario
                        </Link>
                      ) : canOpenAssignment(row) ? (
                        <div className="flex flex-col items-end gap-2">
                          <button
                            type="button"
                            className={btnPrimary}
                            aria-label={`Asignar chofer a ${row.trackingNumber}`}
                            disabled={refreshing || !!error}
                            onClick={() => onAssign(row)}
                          >
                            Asignar chofer
                          </button>
                          <Link
                            className="text-xs font-medium text-primary underline"
                            to={orderDetailHref(row.id)}
                          >
                            Ver detalle
                          </Link>
                        </div>
                      ) : row.status === 'DELIVERY_ASSIGNED' ? (
                        <button
                          type="button"
                          className={btnSecondarySm}
                          onClick={() => handoffs(row)}
                        >
                          Validar salida
                        </button>
                      ) : row.status === 'OUT_FOR_DELIVERY' ||
                        row.status === 'ARRIVED_FOR_DELIVERY' ? (
                        <Link
                          className={btnSecondarySm}
                          to={orderDetailHref(row.id, 'logistics')}
                        >
                          Ver seguimiento
                        </Link>
                      ) : (
                        <Link
                          className={btnSecondarySm}
                          to={orderDetailHref(row.id)}
                        >
                          Ver detalle
                        </Link>
                      )}
                      {row.status === 'READY_FOR_DELIVERY' && !row.slotId && (
                        <p className="mt-2 text-xs text-subtle">
                          Administración o supervisión debe programar la entrega.
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <TablePagination pagination={pagination} label="entregas" />
          </>
        )}
      </div>
    </section>
  );
}
