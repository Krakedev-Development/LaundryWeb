import {
  DELIVERY_STATUS_LABEL,
  type DeliveryServerStatus,
} from '../../services/api/deliveriesApi';
import { TONE_STYLE } from '../../shared/ui/statusTone';
const styles = {
  READY_FOR_DELIVERY: TONE_STYLE.action.badge,
  DELIVERY_ASSIGNED: TONE_STYLE.progress.badge,
  OUT_FOR_DELIVERY: TONE_STYLE.progress.badge,
  ARRIVED_FOR_DELIVERY: TONE_STYLE.progress.badge,
  DELIVERED: TONE_STYLE.done.badge,
};
export function DeliveryStatusBadge({
  status,
}: {
  status: DeliveryServerStatus;
}) {
  return (
    <span
      className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${styles[status]}`}
    >
      {DELIVERY_STATUS_LABEL[status]}
    </span>
  );
}
