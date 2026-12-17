import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LoaderCircle, RefreshCw } from 'lucide-react';
import { Modal } from '../../shared/ui/Modal';
import {
  btnPrimary,
  btnSecondary,
  btnSecondarySm,
} from '../../shared/ui/controls';
import { DriverCandidateCard } from '../../components/common/DriverCandidateCard';
import type { BackendDriver } from '../../services/api/driversApi';
import {
  assignDeliveryDriver,
  type DeliveryRow,
} from '../../services/api/deliveriesApi';
import { orderDetailHref } from '../../services/operationsLinks';
import { storageService } from '../../services/storage';
import { useApp } from '../../context/AppContext';
import { useDeliveryCandidates } from './useDeliveryCandidates';
import { DeliverySchedule } from './DeliverySchedule';
import { DeliveryStatusBadge } from './DeliveryStatusBadge';
import { requiresDeliveryReschedule } from './presentation';

export function DeliveryAssignmentModal({
  row,
  available,
  drivers,
  refreshing,
  ready,
  revision,
  onClose,
  onRefresh,
  onAssigned,
}: {
  row: DeliveryRow;
  available: boolean;
  drivers: BackendDriver[];
  refreshing: boolean;
  ready: boolean;
  revision: number;
  onClose(): void;
  onRefresh(): void;
  onAssigned(row: DeliveryRow): void;
}) {
  const { showToast } = useApp();
  const facilityName = drivers.find(
    (driver) => driver.facilityId === row.facilityId && driver.facilityName,
  )?.facilityName;
  const policy = storageService.getWorkflow().businessPolicy;
  const candidates = useDeliveryCandidates(
    available ? row : undefined,
    drivers,
    policy,
    revision,
  );
  const [driverId, setDriverId] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const selected = candidates.eligible.find((driver) => driver.id === driverId);
  useEffect(() => {
    if (!driverId || candidates.loading || refreshing) return;
    if (!selected || !available) {
      const reason = candidates.excluded
        .find((item) => item.driver.id === driverId)
        ?.reasons.join(' · ');
      setDriverId('');
      setNotice(
        reason ||
          'La disponibilidad del chofer cambió. Revisa los candidatos antes de continuar.',
      );
    }
  }, [
    driverId,
    candidates.loading,
    refreshing,
    selected,
    available,
    candidates.excluded,
  ]);
  const canConfirm =
    available &&
    ready &&
    !!selected &&
    !refreshing &&
    !candidates.loading &&
    !busy;
  const close = () => {
    if (!saving.current) onClose();
  };
  const confirm = async () => {
    if (!canConfirm || !driverId || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const updated = await assignDeliveryDriver(
        row.id,
        driverId,
        row.version,
        drivers,
      );
      showToast({
        type: 'success',
        title: 'Chofer de entrega asignado',
        message: 'La asignación quedó registrada en el servidor.',
      });
      onAssigned(updated);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo asignar el chofer.',
      );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Asignar chofer de entrega"
      description={`${row.trackingNumber} · Entrega a domicilio`}
      onClose={close}
      closeDisabled={busy}
      trapFocus
      respectReducedMotion
      className="delivery-assignment-dialog"
      footer={
        <>
          {error && (
            <p role="alert" className="mb-3 text-sm text-rose-700">
              {error}
            </p>
          )}
          <div className="delivery-assignment-footer">
            <div aria-live="polite" className="min-w-0 text-xs text-subtle">
              {selected ? (
                <>
                  <span className="block">Chofer seleccionado</span>
                  <strong className="mt-1 block text-sm text-ink">
                    {selected.name}
                  </strong>
                  <span className="mt-1 block">{row.trackingNumber}</span>
                </>
              ) : (
                'Selecciona un chofer para continuar.'
              )}
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                className={btnSecondary}
                onClick={close}
                disabled={busy}
              >
                Cancelar
              </button>
              <button
                type="button"
                className={btnPrimary}
                onClick={() => void confirm()}
                disabled={!canConfirm}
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
      <div className="delivery-assignment-body">
        <dl className="delivery-assignment-summary">
          <div>
            <dt>Cliente</dt>
            <dd>{row.customerName}</dd>
            {facilityName && (
              <>
                <dt className="mt-3">Sede operativa</dt>
                <dd>{facilityName}</dd>
              </>
            )}
          </div>
          <div>
            <dt>Programación de entrega</dt>
            <dd>
              <DeliverySchedule row={row} />
            </dd>
          </div>
          <div>
            <dt>Estado</dt>
            <dd>
              <DeliveryStatusBadge status={row.status} />
            </dd>
          </div>
          <div className="delivery-assignment-address">
            <dt>Dirección de entrega</dt>
            <dd>{row.addressText || 'Dirección no disponible'}</dd>
          </div>
        </dl>
        {requiresDeliveryReschedule(row) && (
          <p className="delivery-modal-notice">
            Esta entrega requiere reprogramación según el servidor.{' '}
            <Link
              className="font-semibold underline"
              to={orderDetailHref(row.id, 'operation')}
            >
              Gestionar horario en el detalle
            </Link>
          </p>
        )}
        {!available && (
          <p role="alert" className="delivery-modal-notice">
            Esta entrega ya no está disponible para asignación. Consulta su
            estado en el detalle.
          </p>
        )}
        {!ready && (
          <p role="alert" className="delivery-modal-notice">
            No se pudo actualizar la información. Actualiza antes de confirmar.
          </p>
        )}
        {notice && (
          <p role="status" className="delivery-modal-notice">
            {notice}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink">
            Choferes elegibles
            {!candidates.loading ? ` (${candidates.eligible.length})` : ''}
          </h3>
          <button
            type="button"
            className={btnSecondarySm}
            disabled={busy || refreshing}
            onClick={onRefresh}
          >
            <RefreshCw
              aria-hidden="true"
              className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`}
            />
            Actualizar candidatos
          </button>
        </div>
        {(candidates.loading || refreshing) && (
          <p
            role="status"
            className="mt-3 flex items-center gap-2 text-xs text-subtle"
          >
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            Consultando choferes…
          </p>
        )}
        {candidates.error && (
          <p role="status" className="mt-3 text-xs text-amber-800">
            {candidates.error}
          </p>
        )}
        {available &&
          !candidates.loading &&
          !refreshing &&
          !candidates.eligible.length && (
            <div className="delivery-empty">
              <p className="font-semibold text-ink">Sin choferes elegibles</p>
              <p>Revisa su disponibilidad, sede y capacidad.</p>
            </div>
          )}
        <div
          className="delivery-candidate-list"
          aria-busy={candidates.loading || refreshing}
        >
          {candidates.eligible.map((driver) => {
            const rank = candidates.byId.get(driver.id);
            const max =
              rank?.maxOrders ??
              (typeof policy.driverLimit === 'number' && policy.driverLimit > 0
                ? policy.driverLimit
                : undefined);
            return (
              <DriverCandidateCard
                key={driver.id}
                driver={{
                  id: driver.id,
                  name: driver.name,
                  status: driver.status,
                  facilityName: driver.facilityName,
                  activeOrders: driver.activeLegsCount,
                }}
                candidate={{ ...rank, maxOrders: max }}
                destination="entrega"
                showEstimates={!!rank}
                recommended={candidates.recommendedId === driver.id}
                selected={driverId === driver.id}
                disabled={
                  busy ||
                  refreshing ||
                  candidates.loading ||
                  !available ||
                  !ready
                }
                onSelect={() => {
                  if (
                    busy ||
                    refreshing ||
                    candidates.loading ||
                    !ready ||
                    !available
                  )
                    return;
                  setDriverId(driver.id);
                  setError('');
                  setNotice('');
                }}
              />
            );
          })}
        </div>
        {!!candidates.excluded.length && (
          <details className="delivery-excluded">
            <summary className="w-fit cursor-pointer rounded text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-primary">
              Choferes no elegibles ({candidates.excluded.length})
            </summary>
            <ul
              aria-label="Choferes no elegibles"
              className="mt-3 divide-y divide-slate-100"
            >
              {candidates.excluded.map(({ driver, reasons }) => (
                <li key={driver.id} className="py-3 text-xs text-subtle">
                  <strong className="block text-sm font-medium text-ink">
                    {driver.name}
                  </strong>
                  <span className="mt-1 block">{reasons.join(' · ')}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </Modal>
  );
}
