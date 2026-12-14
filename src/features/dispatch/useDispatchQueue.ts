import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { operationalStage } from '../../services/fulfillment';
import { fetchFullOrders } from '../../services/api/ordersApi';
import { syncDrivers } from '../../services/api/driversApi';
import { storageService } from '../../services/storage';
import { useOrderStatusRealtime } from '../../hooks/useOrderStatusRealtime';
import type { Driver, Order } from '../../types';

export const waitsForPickup = (order: Order) =>
  order.status === 'CONFIRMED' ||
  (!order.pickupNeedsScheduling &&
    operationalStage(order) === 'PICKUP_PENDING');
export function useDispatchQueue() {
  const context = useApp();
  const latest = useRef(context);
  latest.current = context;
  const [queue, setQueue] = useState<Order[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(true);
  const [revision, setRevision] = useState(0);
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const current = ++generation.current;
    setRefreshing(true);
    const { orders, drivers, customers, facilities } = latest.current;
    try {
      const [list, remoteDrivers] = await Promise.all([
        fetchFullOrders(
          { status: 'CONFIRMED', pageSize: 100 },
          orders,
          customers,
          facilities,
          drivers,
        ),
        syncDrivers(facilities, drivers).catch(() => [] as Driver[]),
      ]);
      if (current !== generation.current) return;
      if (remoteDrivers.length) storageService.saveDrivers(remoteDrivers);
      setQueue(list.filter(waitsForPickup));
      setError('');
      setState('ready');
      setRevision((value) => value + 1);
    } catch (err) {
      if (current !== generation.current) return;
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo conectar con el servidor.',
      );
      setState('error');
    } finally {
      if (current === generation.current) setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
    return () => {
      ++generation.current;
    };
  }, [refresh]);
  useOrderStatusRealtime(() => void refresh());
  const confirmed = (order: Order) =>
    setQueue((current) =>
      current
        .map((o) => (o.id === order.id ? order : o))
        .filter(waitsForPickup),
    );
  return { queue, state, error, refreshing, revision, refresh, confirmed };
}
