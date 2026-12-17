import type { Order } from '../../types';

export {
  formatArrival,
  formatDistance,
} from '../../shared/logisticsPresentation';
export function pickupSchedule(order: Order) {
  const { date, timeSlot } = order.pickupSource ?? {};
  let label = '';
  if (
    date &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(`${date}T12:00:00Z`))
  ) {
    label = new Intl.DateTimeFormat('es-EC', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${date}T12:00:00Z`));
  }
  return (
    [label, timeSlot].filter(Boolean).join(' · ') || 'Sin horario informado'
  );
}
export const priorityLabel = {
  URGENT: 'Urgente',
  HIGH: 'Alta',
  NORMAL: 'Normal',
  LOW: 'Baja',
};
