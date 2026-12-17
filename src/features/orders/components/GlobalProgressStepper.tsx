import { Check, AlertTriangle, Clock } from 'lucide-react';
import type { Order } from '../../../types';
import { requestProgress } from '../model/requestPresentation';
export {
  getMilestoneIndex,
  isPendingPaymentOrConfirmation,
  isOrderClosed,
} from '../model/orderDisplay';
export interface MilestoneStep {
  id: string;
  label: string;
  description: string;
}
export const MILESTONES: MilestoneStep[] = [
  {
    id: 'confirmation',
    label: 'Confirmación',
    description: 'Validación de pago y solicitud',
  },
  {
    id: 'picked_up',
    label: 'Recogida',
    description: 'Recogida y traslado a la sede',
  },
  {
    id: 'in_facility',
    label: 'En planta',
    description: 'Inspección, lavado y control',
  },
  { id: 'ready', label: 'Listo', description: 'Despacho o retiro en sede' },
  {
    id: 'delivered',
    label: 'Entregado',
    description: 'Entrega y cierre de la solicitud',
  },
];
export function GlobalProgressStepper({
  order,
  requiresReschedule = false,
}: {
  order: Order;
  requiresReschedule?: boolean;
}) {
  const { index, cancelled, held, closed } = requestProgress(order);
  const blocked =
    held || requiresReschedule || order.pricing?.paymentStatus === 'PENDING';
  const context = cancelled
    ? 'Solicitud cancelada. El historial se conserva.'
    : requiresReschedule
      ? 'Reprogramación requerida antes de continuar.'
      : held
        ? 'La solicitud requiere revisión.'
        : index === 0
          ? 'Pendiente de pago o validación.'
          : index === 1 && !order.pickup.driverId
            ? 'Recogida pendiente de asignación.'
            : closed
              ? 'Solicitud finalizada.'
              : index === null
                ? 'Consulta el historial para conocer la etapa anterior.'
                : MILESTONES[index].description;
  return (
    <section
      aria-label="Progreso global"
      data-spotlight=""
      className="detail-progress fintech-card rise-in p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">
          Progreso de la solicitud
        </h2>
        <span className="text-xs text-subtle">
          {cancelled
            ? 'Cancelada'
            : index === null
              ? 'En revisión'
              : closed
                ? 'Finalizada'
                : `Etapa ${index + 1} de 5`}
        </span>
      </div>
      <ol className="grid grid-cols-5 gap-1 sm:gap-3">
        {MILESTONES.map((step, i) => {
          const complete =
            !cancelled && (closed || (index !== null && i < index));
          const current = !cancelled && !closed && index === i;
          return (
            <li
              key={step.id}
              aria-current={current ? 'step' : undefined}
              className="relative min-w-0 text-center"
              title={step.description}
            >
              {i < 4 && (
                <span
                  aria-hidden
                  className={`absolute left-1/2 top-[11px] h-0.5 w-full rounded-full ${complete ? 'bg-gradient-to-r from-emerald-500 to-sky-500' : 'bg-slate-200'}`}
                />
              )}
              <span
                className={`relative mx-auto flex size-6 items-center justify-center rounded-full text-[11px] font-semibold ${complete ? 'bg-gradient-to-b from-emerald-500 to-emerald-700 text-white shadow-[0_0_12px_-2px_rgba(46,125,91,0.6)]' : current ? (blocked ? 'pulse-dot bg-amber-100 text-amber-900 ring-1 ring-amber-300' : 'pulse-dot bg-gradient-to-b from-primary-bright to-primary text-white ring-4 ring-sky-500/20 shadow-[0_0_14px_-2px_rgba(21,121,230,0.7)]') : 'border border-slate-200 bg-slate-50 text-slate-400'}`}
              >
                {complete ? (
                  <Check size={13} aria-hidden />
                ) : current ? (
                  blocked ? (
                    <AlertTriangle size={13} aria-hidden />
                  ) : (
                    <Clock size={13} aria-hidden />
                  )
                ) : (
                  i + 1
                )}
              </span>
              <span
                className={`mt-1.5 block text-[11px] sm:text-xs ${current ? 'font-semibold text-ink' : 'text-subtle'}`}
              >
                {step.label}
              </span>
              <span className="sr-only">
                {complete
                  ? 'Completada'
                  : current
                    ? blocked
                      ? 'Actual, requiere atención'
                      : 'Actual'
                    : cancelled
                      ? 'Sin completar por cancelación'
                      : 'Pendiente'}
              </span>
            </li>
          );
        })}
      </ol>
      <p
        className={`mt-3 text-xs ${blocked && !cancelled ? 'text-amber-800' : 'text-subtle'}`}
      >
        {context}
      </p>
    </section>
  );
}
