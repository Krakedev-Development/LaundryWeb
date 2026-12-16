import { useEffect, useState } from 'react';
import type { DeliveryRow } from '../../services/api/deliveriesApi';
import { storageService } from '../../services/storage';
import {
  displayDeliveryDate,
  slotHasElapsed,
  requiresDeliveryReschedule,
} from './presentation';

export function DeliverySchedule({ row }: { row: DeliveryRow }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const elapsed = slotHasElapsed(
    row,
    storageService.getSettings().timezone,
    now,
  );
  return (
    <div className="delivery-schedule">
      <span className="block font-medium text-ink">
        {displayDeliveryDate(row.scheduledDate)}
      </span>
      <span className="mt-1 block text-xs text-subtle">
        {row.slotLabel.replace(/\s+-\s+/g, '–')}
      </span>
      {requiresDeliveryReschedule(row) ? (
        <span className="mt-1 block text-xs font-medium text-amber-800">
          Reprogramación requerida
        </span>
      ) : (
        elapsed && (
          <span className="mt-1 block text-xs text-amber-800">
            Franja transcurrida
          </span>
        )
      )}
    </div>
  );
}
