import React from 'react';
import { motion } from 'motion/react';
import { CheckCircle2 } from 'lucide-react';

interface EmptyStateProps {
  title?: string;
  subtitle?: string;
  icon?: React.ReactNode;
  action?: {
    label: string;
    onClick: () => void;
  };
  compact?: boolean;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title = 'Todo está bajo control',
  subtitle = 'No se encontraron registros activos para los criterios seleccionados.',
  icon,
  action,
  compact = false,
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-3xl border border-dashed border-sky-300/60 bg-gradient-to-b from-white/90 to-sky-50/50 text-center ${
        compact ? 'px-4 py-8' : 'px-6 py-14'
      }`}
    >
      <div className="mb-3.5 capsule animate-float flex size-12 items-center justify-center rounded-full border border-sky-200 bg-gradient-to-b from-sky-50 to-sky-100 text-primary shadow-[0_8px_24px_-8px_rgba(21,121,230,0.5)]">
        {icon || <CheckCircle2 className="h-6 w-6 text-primary" />}
      </div>
      <h3 className="text-sm font-bold tracking-tight text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-subtle">
        {subtitle}
      </p>
      {action && (
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={action.onClick}
          className="btn-sheen mt-4 inline-flex cursor-pointer items-center justify-center rounded-full bg-gradient-to-b from-primary-bright to-primary px-5 py-2 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_8px_20px_-8px_rgba(21,121,230,0.7)] transition-all hover:from-sky-600 hover:to-primary-hover"
        >
          {action.label}
        </motion.button>
      )}
    </div>
  );
};
