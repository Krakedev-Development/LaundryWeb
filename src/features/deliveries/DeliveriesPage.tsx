import { CalendarClock, Truck, CheckCircle2, Package } from 'lucide-react';
import { MetricCard } from '../../components/common/MetricCard';
import { useEffect, useRef, useState } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import { PageHeader } from '../../components/common/PageHeader';
import { btnSecondarySm } from '../../shared/ui/controls';
import { DELIVERY_STATUS_LABEL } from '../../services/api/deliveriesApi';
import type { DeliveryRow } from '../../services/api/deliveriesApi';
import { orderDetailHref } from '../../services/operationsLinks';
import { useDeliveries } from './useDeliveries';
import { DeliveryInbox, type DeliveryFilters } from './DeliveryInbox';
import { DeliveryAssignmentModal } from './DeliveryAssignmentModal';
import {
  canOpenAssignment,
  DELIVERY_VIEWS,
  deliverySummary,
} from './presentation';
import './deliveries.css';

export function DeliveriesPage() {
  const data = useDeliveries();
  const location = useLocation(),
    navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedId = useRef(searchParams.get('pedido'));
  const handled = useRef(false);
  const [notListed, setNotListed] = useState('');
  const [notAssignable, setNotAssignable] = useState<DeliveryRow | null>(null);
  const [active, setActive] = useState<DeliveryRow | null>(null);
  const [filters, setFilters] = useState<DeliveryFilters>(() => {
    const saved = location.state?.deliveryFilters;
    return {
      view: DELIVERY_VIEWS.some((v) => v.id === saved?.view)
        ? saved.view
        : 'all',
      status: saved?.status in DELIVERY_STATUS_LABEL ? saved.status : 'ALL',
      driver: typeof saved?.driver === 'string' ? saved.driver : 'ALL',
      search: typeof saved?.search === 'string' ? saved.search : '',
    };
  });
  useEffect(() => {
    navigate(
      { pathname: location.pathname, search: location.search },
      { replace: true, state: { ...location.state, deliveryFilters: filters } },
    );
  }, [filters, navigate, location.pathname, location.search]);
  useEffect(() => {
    if (!data.hasLoaded || handled.current || !requestedId.current) return;
    handled.current = true;
    const row = data.rows.find((r) => r.id === requestedId.current);
    if (!row) setNotListed(requestedId.current);
    else if (canOpenAssignment(row)) setActive(row);
    else setNotAssignable(row);
  }, [data.hasLoaded, data.rows]);
  const current = active
    ? data.rows.find((row) => row.id === active.id)
    : undefined;
  const metrics = deliverySummary(data.rows);
  const summary = [
    {
      label: 'A entregar hoy',
      value: metrics.today,
      icon: CalendarClock,
      subtitle: 'Programadas para hoy',
      help: 'Entregas cargadas cuya fecha programada es hoy, independientemente de su estado.',
    },
    {
      label: 'En ruta',
      value: metrics.route,
      icon: Truck,
      subtitle: 'En ruta o en domicilio',
      help: 'Solicitudes en ruta o en domicilio.',
    },
    {
      label: 'Entregadas (franja hoy)',
      value: metrics.delivered,
      icon: CheckCircle2,
      subtitle: 'Franja de hoy',
      help: 'Estado Entregada y fecha programada de hoy. No se calcula por la fecha de confirmación.',
    },
    {
      label: 'En cola',
      value: metrics.queue,
      icon: Package,
      subtitle: 'Total cargado',
      help: 'Todas las solicitudes de entrega a domicilio cargadas, incluidas las entregadas.',
    },
  ];
  return (
    <div className="operations-visual-theme deliveries-page space-y-4">
      <PageHeader
        title="Entregas"
        subtitle="Gestiona las asignaciones y el seguimiento de entregas a domicilio."
      />
      <section
        className="delivery-operational-summary"
        aria-label="Resumen operativo"
      >
        {summary.map(({ icon: Icon, ...metric }, index) => (
          <div key={metric.label} title={metric.help}>
            <MetricCard
              title={metric.label}
              value={data.hasLoaded ? metric.value : '—'}
              subtitle={metric.subtitle}
              icon={<Icon className="size-5" aria-hidden="true" />}
              variant={index === 2 ? 'success' : 'default'}
            />
          </div>
        ))}
      </section>
      {data.error && data.hasLoaded && (
        <p className="text-xs text-amber-800">
          El resumen corresponde a la última consulta disponible.
        </p>
      )}
      {notListed && (
        <div role="status" className="delivery-page-notice">
          <p>
            Esta solicitud no está en las entregas a domicilio. Puede que aún no
            esté lista o que el cliente retire en sede.{' '}
            <Link
              className="font-semibold underline"
              to={orderDetailHref(notListed)}
            >
              Ver la solicitud
            </Link>
          </p>
          <button
            type="button"
            className={btnSecondarySm}
            onClick={() => setNotListed('')}
          >
            Entendido
          </button>
        </div>
      )}
      {notAssignable && (
        <div role="status" className="delivery-page-notice">
          <p>
            Esta entrega no está disponible para una nueva asignación.{' '}
            <Link
              className="font-semibold underline"
              to={orderDetailHref(notAssignable.id)}
            >
              Ver detalle de {notAssignable.trackingNumber}
            </Link>
          </p>
          <button
            type="button"
            className={btnSecondarySm}
            onClick={() => setNotAssignable(null)}
          >
            Entendido
          </button>
        </div>
      )}
      <DeliveryInbox
        {...data}
        filters={filters}
        onFilters={setFilters}
        onRefresh={() => void data.load()}
        onAssign={setActive}
      />
      <p className="text-xs text-subtle">
        La salida a ruta y la entrega se confirman con custodia en los flujos
        correspondientes.
      </p>
      {active && (
        <DeliveryAssignmentModal
          key={active.id}
          row={current ?? active}
          available={!!current && canOpenAssignment(current)}
          drivers={data.drivers}
          ready={!data.error}
          refreshing={data.refreshing}
          revision={data.revision}
          onRefresh={() => void data.load()}
          onClose={() => setActive(null)}
          onAssigned={(updated) => {
            data.assigned(updated);
            setActive(null);
            requestAnimationFrame(() =>
              document.getElementById('delivery-search')?.focus(),
            );
          }}
        />
      )}
    </div>
  );
}
