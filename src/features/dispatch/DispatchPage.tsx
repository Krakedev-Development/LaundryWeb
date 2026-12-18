import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
import {
  PageHeader,
  PageHeaderActions,
} from '../../components/common/PageHeader';
import { btnSecondarySm } from '../../shared/ui/controls';
import { getOrder } from '../../services/api/ordersApi';
import { deliveriesHref } from '../../services/operationsLinks';
import type { Order } from '../../types';
import { useDispatchQueue } from './useDispatchQueue';
import { PendingPickupTable } from './PendingPickupTable';
import { DriverAssignmentModal } from './DriverAssignmentModal';
import './dispatch.css';

export function DispatchPage() {
  const { queue, state, error, refreshing, revision, refresh, confirmed } =
    useDispatchQueue();
  const [active, setActive] = useState<Order | null>(null);
  const [notWaiting, setNotWaiting] = useState('');
  const [searchParams] = useSearchParams();
  const requestedId = searchParams.get('pedido');
  const requestHandled = useRef(false);
  const navigate = useNavigate();
  useEffect(() => {
    if (!requestedId || requestHandled.current || state !== 'ready') return;
    requestHandled.current = true;
    const target = queue.find((o) => o.id === requestedId);
    if (target) {
      setActive(target);
      return;
    }
    let cancelled = false;
    getOrder(requestedId)
      .then((detail) => {
        if (cancelled) return;
        if (detail.status === 'READY_FOR_DELIVERY')
          navigate(deliveriesHref(requestedId), { replace: true });
        else setNotWaiting(requestedId);
      })
      .catch(() => {
        if (!cancelled) setNotWaiting(requestedId);
      });
    return () => {
      cancelled = true;
    };
  }, [requestedId, state]);
  const current = active ? queue.find((o) => o.id === active.id) : undefined;
  return (
    <div className="operations-visual-theme dispatch-page space-y-4">
      <PageHeader
        title="Despacho"
        subtitle="Gestiona la asignación de choferes para recogidas a domicilio."
      />
      <PageHeaderActions>
        <button
          className={btnSecondarySm}
          type="button"
          onClick={() => void refresh()}
          disabled={refreshing}
        >
          <RotateCcw
            aria-hidden="true"
            className={`size-4 ${refreshing ? 'animate-spin' : ''}`}
          />
          {refreshing ? 'Actualizando…' : 'Actualizar'}
        </button>
      </PageHeaderActions>
      {state === 'error' && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
        >
          <p className="font-semibold">
            No se pudo cargar la cola de despacho del servidor.
          </p>
          <p className="mt-1">
            {error} Sin conexión no se puede asignar chofer.
          </p>
          <button
            className={`${btnSecondarySm} mt-3`}
            onClick={() => void refresh()}
          >
            Reintentar
          </button>
        </div>
      )}
      {notWaiting && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900"
        >
          <p>
            Esta solicitud ya no espera chofer.{' '}
            <Link className="underline" to={`/operations/orders/${notWaiting}`}>
              Ver la solicitud
            </Link>
          </p>
          <button className={btnSecondarySm} onClick={() => setNotWaiting('')}>
            Entendido
          </button>
        </div>
      )}
      <PendingPickupTable
        queue={queue}
        state={state}
        refreshing={refreshing}
        onAssign={setActive}
      />
      {active && (
        <DriverAssignmentModal
          key={active.id}
          order={current ?? active}
          available={!!current}
          queueReady={state === 'ready'}
          refreshing={refreshing}
          revision={revision}
          onRefresh={refresh}
          onClose={() => setActive(null)}
          onAssigned={(mapped) => {
            confirmed(mapped);
            setActive(null);
            void refresh();
            requestAnimationFrame(() =>
              document.getElementById('dispatch-search')?.focus(),
            );
          }}
        />
      )}
    </div>
  );
}
