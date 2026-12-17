import { useEffect, useState } from 'react';
import {
  deliveryDriverOptions,
  type DeliveryRow,
} from '../../services/api/deliveriesApi';
import {
  getOrderDriverCandidates,
  type ServerDriverCandidate,
} from '../../services/api/ordersApi';
import type { BackendDriver } from '../../services/api/driversApi';

export function useDeliveryCandidates(
  row: DeliveryRow | undefined,
  drivers: BackendDriver[],
  policy: { driverLimit?: number; enforceDriverLimit?: boolean },
  revision: number,
) {
  const signature = JSON.stringify([
    row?.id,
    row?.status,
    row?.facilityId,
    row?.version,
    row?.slotId,
    revision,
    policy.driverLimit,
    policy.enforceDriverLimit,
    drivers.map((d) => [d.id, d.status, d.facilityId, d.activeLegsCount]),
  ]);
  const [result, setResult] = useState<{
    key: string;
    candidates: ServerDriverCandidate[];
    error: string;
  } | null>(null);
  useEffect(() => {
    if (!row || row.status !== 'READY_FOR_DELIVERY') return;
    let cancelled = false;
    getOrderDriverCandidates(row.id, 'OUTBOUND')
      .then((value) => {
        if (!cancelled)
          setResult({
            key: signature,
            candidates: Array.isArray(value.candidates) ? value.candidates : [],
            error: '',
          });
      })
      .catch(() => {
        if (!cancelled)
          setResult({
            key: signature,
            candidates: [],
            error:
              'Estimaciones no disponibles. Puedes revisar los choferes disponibles y volver a actualizar.',
          });
      });
    return () => {
      cancelled = true;
    };
  }, [signature]);
  const current = result?.key === signature;
  const ranked = current ? result.candidates : [];
  const base = row
    ? deliveryDriverOptions(drivers, row.facilityId, policy)
    : { eligible: [], excluded: [] };
  const rankOrder = new Map(
    ranked.map((candidate, index) => [candidate.driverId, index]),
  );
  const eligible = ranked.length
    ? [...base.eligible].sort(
        (a, b) => (rankOrder.get(a.id) ?? 999) - (rankOrder.get(b.id) ?? 999),
      )
    : base.eligible;
  const byId = new Map(
    ranked.map((candidate) => [candidate.driverId, candidate]),
  );
  return {
    eligible,
    excluded: base.excluded,
    byId,
    recommendedId:
      eligible[0] && byId.has(eligible[0].id) ? eligible[0].id : undefined,
    loading: !!row && row.status === 'READY_FOR_DELIVERY' && !current,
    error: current ? result.error : '',
  };
}
