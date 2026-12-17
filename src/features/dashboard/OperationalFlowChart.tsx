import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { focusRing } from '../../shared/ui/controls';
import type { ReportLive } from '../../services/api/reportsApi';
import { flowModel, type Phase } from './dashboardModel';
import { ChartEmptyState, DashboardSection, SectionError, SectionSkeleton } from './DashboardShared';
import type { Source } from './useDashboardData';

const PHASE_GRADIENT: Record<Phase, string> = {
  PICKUP: 'from-sky-400 to-sky-600 shadow-[0_0_14px_-2px_rgba(21,121,230,0.6)]',
  PLANT: 'from-sky-800 to-sky-950 shadow-[0_0_14px_-2px_rgba(13,62,124,0.6)]',
  DELIVERY: 'from-lime-400 to-lime-600 shadow-[0_0_14px_-2px_rgba(143,207,106,0.75)]',
};

export function OperationalFlowChart({
  live,
  onRetry,
}: {
  live: Source<ReportLive>;
  onRetry: () => void;
}) {
  const data = live.data;
  const flow = data ? flowModel(data.open) : null;

  return (
    <DashboardSection
      title="Ciclo operativo"
      description="Solicitudes activas por fase"
      action={{ label: 'Ver solicitudes', to: '/operations/orders' }}
      className="xl:col-span-5"
    >
      {live.loading && !data ? (
        <SectionSkeleton rows={3} />
      ) : !flow ? (
        <SectionError message={live.error ?? 'No se pudo cargar el ciclo operativo.'} onRetry={onRetry} />
      ) : flow.total === 0 ? (
        <>
          <ChartEmptyState>No hay solicitudes activas actualmente.</ChartEmptyState>
          <FlowNotes paymentPending={flow.paymentPending} held={flow.held} />
        </>
      ) : (
        <div className="flex flex-1 flex-col">
          {live.error && (
            <p role="alert" className="mb-3 text-xs text-amber-800">
              Datos desactualizados: {live.error}
            </p>
          )}
          <ul className="space-y-5">
            {flow.phases.map((phase) => (
              <li key={phase.id}>
                <Link
                  to={phase.path}
                  aria-label={`${phase.label}: ${phase.count} solicitudes. Abrir`}
                  className={`group block rounded-lg ${focusRing}`}
                >
                  <div className="mb-1.5 flex items-baseline justify-between gap-3">
                    <span className="text-sm font-semibold text-ink group-hover:text-primary">{phase.label}</span>
                    <span className="text-lg font-bold tabular-nums text-ink">{phase.count}</span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-sky-100/80 shadow-[inset_0_1px_2px_rgba(10,31,68,0.1)]" aria-hidden>
                    <motion.div
                      className={`h-full rounded-full bg-gradient-to-r ${PHASE_GRADIENT[phase.id]}`}
                      initial={{ width: 0 }}
                      animate={{ width: `${flow.max ? (phase.count / flow.max) * 100 : 0}%` }}
                      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </div>
                  <p className="mt-1.5 text-[13px] text-subtle">
                    {phase.parts.length
                      ? phase.parts.map((p) => `${p.count} ${p.label}`).join(' · ')
                      : 'Sin solicitudes en esta fase'}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-auto border-t border-line pt-4">
            <p className="mt-0 flex items-baseline justify-between text-sm">
              <span className="font-medium text-slate-600">Total de solicitudes activas</span>
              <strong className="text-lg tabular-nums text-ink">{flow.total}</strong>
            </p>
            <FlowNotes paymentPending={flow.paymentPending} held={flow.held} />
          </div>
        </div>
      )}
    </DashboardSection>
  );
}

// Solicitudes abiertas que todavía no avanzan por las tres fases.
function FlowNotes({ paymentPending, held }: { paymentPending: number; held: number }) {
  if (!paymentPending && !held) return null;
  return (
    <p className="mt-2 text-[13px] text-subtle">
      Aparte, fuera de las fases:{' '}
      {[
        paymentPending ? `${paymentPending} con pago pendiente` : '',
        held ? `${held} retenidas por incidencia` : '',
      ]
        .filter(Boolean)
        .join(' · ')}
      .
    </p>
  );
}
