import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchDeliveryRows,
  fetchDeliveryDrivers,
  type DeliveryRow,
} from '../../services/api/deliveriesApi';
import type { BackendDriver } from '../../services/api/driversApi';
import { ApiError } from '../../services/api/apiConfig';
import { useOrderStatusRealtime } from '../../hooks/useOrderStatusRealtime';

export function useDeliveries() {
  const [rows, setRows] = useState<DeliveryRow[]>([]);
  const [drivers, setDrivers] = useState<BackendDriver[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(true);
  const [error, setError] = useState('');
  const [scope, setScope] = useState({ partial: false, missingDetails: 0 });
  const [revision, setRevision] = useState(0);
  const generation = useRef(0),
    busy = useRef(false);
  const load = useCallback(async (quiet = false) => {
    if (!quiet && busy.current) return;
    const current = ++generation.current;
    busy.current = true;
    setRefreshing(true);
    try {
      const [deliveryRows, driverRows] = await Promise.all([
        fetchDeliveryRows({
          onScope: (value) => {
            if (current === generation.current) setScope(value);
          },
        }),
        fetchDeliveryDrivers(),
      ]);
      if (current !== generation.current) return;
      setRows(deliveryRows);
      setDrivers(driverRows);
      setError('');
      setHasLoaded(true);
      setRevision((n) => n + 1);
    } catch (e) {
      if (current !== generation.current) return;
      setError(
        e instanceof ApiError && e.status === 0
          ? 'Sin conexión con el servidor.'
          : e instanceof Error
            ? e.message
            : 'No se pudieron cargar las entregas.',
      );
    } finally {
      if (current === generation.current) {
        busy.current = false;
        setRefreshing(false);
      }
    }
  }, []);
  useEffect(() => {
    void load();
    return () => {
      ++generation.current;
      busy.current = false;
    };
  }, [load]);
  useOrderStatusRealtime(() => void load(true));
  const assigned = (row: DeliveryRow) =>
    setRows((current) => current.map((r) => (r.id === row.id ? row : r)));
  return {
    rows,
    drivers,
    hasLoaded,
    refreshing,
    error,
    scope,
    revision,
    load,
    assigned,
  };
}
