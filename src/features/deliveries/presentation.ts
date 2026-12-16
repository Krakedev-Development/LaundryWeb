import {
  isScheduledToday,
  type DeliveryRow,
  type DeliveryServerStatus,
} from '../../services/api/deliveriesApi';

export const DELIVERY_VIEWS = [
  { id: 'all', label: 'Todas' },
  { id: 'unassigned', label: 'Por asignar' },
  { id: 'assigned', label: 'Asignadas' },
  { id: 'route', label: 'En ruta' },
  { id: 'delivered', label: 'Entregadas' },
] as const;
export type DeliveryView = (typeof DELIVERY_VIEWS)[number]['id'];
export function matchesView(
  row: Pick<DeliveryRow, 'status' | 'driverId'>,
  view: DeliveryView,
) {
  if (view === 'unassigned')
    return row.status === 'READY_FOR_DELIVERY' && !row.driverId;
  if (view === 'assigned') return row.status === 'DELIVERY_ASSIGNED';
  if (view === 'route')
    return (
      row.status === 'OUT_FOR_DELIVERY' || row.status === 'ARRIVED_FOR_DELIVERY'
    );
  if (view === 'delivered') return row.status === 'DELIVERED';
  return true;
}
export const requiresDeliveryReschedule = (row: DeliveryRow) =>
  !!row.scheduling?.requiresReschedule &&
  row.scheduling.expiredLegs.includes('OUTBOUND');
export const canOpenAssignment = (row: DeliveryRow) =>
  row.status === 'READY_FOR_DELIVERY' &&
  !!row.slotId &&
  !row.driverId &&
  !requiresDeliveryReschedule(row);
export function deliverySummary(rows: DeliveryRow[], now = new Date()) {
  return {
    today: rows.filter((r) => isScheduledToday(r.scheduledDate, now)).length,
    route: rows.filter(
      (r) =>
        r.status === 'OUT_FOR_DELIVERY' || r.status === 'ARRIVED_FOR_DELIVERY',
    ).length,
    delivered: rows.filter(
      (r) => r.status === 'DELIVERED' && isScheduledToday(r.scheduledDate, now),
    ).length,
    queue: rows.length,
  };
}
const civilDate = (date: string | null) => {
  const day = date?.slice(0, 10);
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const parsed = new Date(`${day}T12:00:00Z`);
  return Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === day
    ? parsed
    : null;
};
export function displayDeliveryDate(date: string | null) {
  const value = civilDate(date);
  return value
    ? new Intl.DateTimeFormat('es-EC', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(value)
    : 'Sin fecha';
}
export function slotHasElapsed(
  row: DeliveryRow,
  fallbackTimezone = '',
  now = Date.now(),
) {
  if (
    row.status === 'DELIVERED' ||
    !civilDate(row.scheduledDate) ||
    !row.slotEndTime ||
    !/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(row.slotEndTime)
  )
    return false;
  const timezone = row.scheduling?.timezone || fallbackTimezone;
  if (!timezone) return false;
  try {
    const current = new Intl.DateTimeFormat('sv-SE', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(now));
    const end = `${row.scheduledDate!.slice(0, 10)} ${row.slotEndTime.length === 5 ? `${row.slotEndTime}:00` : row.slotEndTime}`;
    return current >= end;
  } catch {
    return false;
  }
}
export function filterDeliveryRows(
  rows: DeliveryRow[],
  view: DeliveryView,
  status: 'ALL' | DeliveryServerStatus,
  driver: string,
  search: string,
) {
  const normalize = (text: string) =>
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('es');
  const needle = normalize(search.trim());
  return rows.filter(
    (row) =>
      matchesView(row, view) &&
      (status === 'ALL' || row.status === status) &&
      (driver === 'ALL' ||
        (driver === 'UNASSIGNED' ? !row.driverId : row.driverId === driver)) &&
      normalize(
        `${row.trackingNumber} ${row.id} ${row.customerName} ${row.addressText}`,
      ).includes(needle),
  );
}
