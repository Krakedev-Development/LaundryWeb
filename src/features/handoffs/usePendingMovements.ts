import { useCallback, useEffect, useRef, useState } from 'react';
import { listOrders } from '../../services/api/ordersApi';
import {
  getFacilities,
  type FacilityResponse,
} from '../../services/api/geoApi';
import { ApiError } from '../../services/api/apiConfig';
import { useOrderStatusRealtime } from '../../hooks/useOrderStatusRealtime';
import { QUEUES, type QueueKey, type MovementRow } from './model';

export function usePendingMovements() {
  const [rows, setRows] = useState<Record<QueueKey, MovementRow[]>>({
    HEADING_TO_FACILITY: [],
    DELIVERY_ASSIGNED: [],
    READY_FOR_PICKUP: [],
  });
  const [facilities, setFacilities] = useState<FacilityResponse[]>([]);
  const [facilitiesError, setFacilitiesError] = useState('');
  const [hasLoaded, setHasLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(true);
  const [error, setError] = useState('');
  const [partial, setPartial] = useState(false);
  const generation = useRef(0);
  const busy = useRef(false);
  const load = useCallback(async (quiet = false) => {
    if (!quiet && busy.current) return;
    const current = ++generation.current;
    busy.current = true;
    setRefreshing(true);
    try {
      const lists = await Promise.all(
        QUEUES.map((q) => listOrders({ status: q.status, pageSize: 100 })),
      );
      if (current !== generation.current) return;
      setRows({
        HEADING_TO_FACILITY: lists[0].data as MovementRow[],
        DELIVERY_ASSIGNED: lists[1].data as MovementRow[],
        READY_FOR_PICKUP: lists[2].data as MovementRow[],
      });
      setPartial(lists.some((list) => list.total > list.data.length));
      setHasLoaded(true);
      setError('');
    } catch (e) {
      if (current !== generation.current) return;
      setError(
        e instanceof ApiError && e.status === 0
          ? 'Sin conexión con el servidor.'
          : e instanceof Error
            ? e.message
            : 'Error desconocido.',
      );
    } finally {
      if (current === generation.current) {
        busy.current = false;
        setRefreshing(false);
      }
    }
  }, []);
  useEffect(() => {
    let cancelled = false;
    void load();
    getFacilities()
      .then((value) => {
        if (!cancelled) setFacilities(value);
      })
      .catch(() => {
        if (!cancelled)
          setFacilitiesError(
            'No se pudieron consultar los nombres de las sedes.',
          );
      });
    return () => {
      cancelled = true;
      ++generation.current;
      busy.current = false;
    };
  }, [load]);
  useOrderStatusRealtime(() => void load(true));
  return {
    rows,
    facilities,
    facilitiesError,
    hasLoaded,
    refreshing,
    error,
    partial,
    load,
  };
}
