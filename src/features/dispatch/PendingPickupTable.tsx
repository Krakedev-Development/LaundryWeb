import { useState } from 'react';
import { Search } from 'lucide-react';
import type { Order } from '../../types';
import { FilterSelect } from '../../shared/ui/FilterSelect';
import { btnPrimary, btnSecondarySm, field } from '../../shared/ui/controls';
import { pickupSchedule, priorityLabel } from './presentation';

export function PendingPickupTable({
  queue,
  state,
  refreshing,
  onAssign,
}: {
  queue: Order[];
  state: 'loading' | 'ready' | 'error';
  refreshing: boolean;
  onAssign(order: Order): void;
}) {
  const [search, setSearch] = useState('');
  const [facility, setFacility] = useState('');
  const [priority, setPriority] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const normalized = (text: string) =>
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('es');
  const needle = normalized(search.trim());
  const rows = queue.filter(
    (o) =>
      (!facility || o.facilityId === facility) &&
      (!priority || o.priority === priority) &&
      normalized(
        [o.id, o.trackingNumber, o.customerName, o.zoneName].join(' '),
      ).includes(needle),
  );
  const facilities = [
    ...new Map(queue.map((o) => [o.facilityId, o.facilityName])).entries(),
  ];
  return (
    <section className="dispatch-inbox" aria-labelledby="dispatch-inbox-title">
      <div className="dispatch-inbox-header">
        <h2
          id="dispatch-inbox-title"
          className="text-base font-semibold text-ink"
        >
          Recogidas pendientes ({queue.length})
        </h2>
        <div className="mt-4 flex items-end justify-between gap-3">
          <div className="relative w-full max-w-sm">
            <label className="sr-only" htmlFor="dispatch-search">
              Buscar solicitud o cliente
            </label>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-3.5 size-4 text-subtle"
            />
            <input
              id="dispatch-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar solicitud o cliente…"
              className={`${field} !mt-0 !pl-9`}
            />
          </div>
          <button
            className={btnSecondarySm}
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            aria-controls="dispatch-filters"
          >
            Filtros{facility || priority ? ' · Activos' : ''}
          </button>
        </div>
        {showFilters && (
          <div
            id="dispatch-filters"
            className="mt-3 flex flex-wrap items-end gap-3"
          >
            <FilterSelect label="Sede" value={facility} onChange={setFacility}>
              <option value="">Todas</option>
              {facilities.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="Prioridad"
              value={priority}
              onChange={setPriority}
            >
              <option value="">Todas</option>
              {Object.entries(priorityLabel).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </FilterSelect>
            <button
              className={btnSecondarySm}
              onClick={() => {
                setFacility('');
                setPriority('');
              }}
            >
              Limpiar filtros
            </button>
          </div>
        )}
      </div>
      {state === 'loading' ? (
        <p role="status" className="dispatch-empty">
          Cargando recogidas pendientes…
        </p>
      ) : state === 'error' && !queue.length ? (
        <p className="dispatch-empty">
          La bandeja no está disponible. Reintenta la consulta.
        </p>
      ) : !queue.length ? (
        <div className="dispatch-empty">
          <p className="font-semibold text-ink">Sin recogidas pendientes</p>
          <p>No existen solicitudes pendientes de asignación.</p>
        </div>
      ) : !rows.length ? (
        <div className="dispatch-empty" role="status">
          <p className="font-semibold text-ink">
            No se encontraron solicitudes.
          </p>
          <p>Prueba con otro criterio de búsqueda.</p>
        </div>
      ) : (
        <table className="dispatch-table">
          <caption className="sr-only">
            Recogidas pendientes de asignación de chofer
          </caption>
          <thead>
            <tr>
              <th>Solicitud / Cliente</th>
              <th>Zona logística / Sede</th>
              <th>Recogida programada</th>
              <th>Prioridad</th>
              <th className="text-right">Acción</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id}>
                <td data-label="Solicitud / Cliente">
                  <strong className="block font-mono text-xs font-semibold text-primary">
                    {o.trackingNumber || o.id}
                  </strong>
                  <span className="mt-1 block text-sm text-ink">
                    {o.customerName}
                  </span>
                </td>
                <td data-label="Zona logística / Sede">
                  <span className="block text-sm text-ink">{o.zoneName}</span>
                  <span className="mt-1 block text-xs text-subtle">
                    {o.facilityName}
                  </span>
                </td>
                <td
                  data-label="Recogida programada"
                  className="text-xs text-ink"
                >
                  {pickupSchedule(o)}
                </td>
                <td data-label="Prioridad" className="text-xs text-subtle">
                  {priorityLabel[o.priority] ?? 'Sin información'}
                </td>
                <td className="dispatch-table-action">
                  <button
                    type="button"
                    className={btnPrimary}
                    disabled={refreshing || state !== 'ready'}
                    aria-label={`Asignar chofer a ${o.trackingNumber || o.id}`}
                    onClick={() => onAssign(o)}
                  >
                    Asignar <span aria-hidden="true">→</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {state !== 'loading' && (
        <p
          role="status"
          className="border-t border-slate-100 px-5 py-3 text-xs text-subtle"
        >
          Mostrando {rows.length} de {queue.length} solicitudes pendientes
          {refreshing ? ' · Actualizando…' : ''}
        </p>
      )}
    </section>
  );
}
