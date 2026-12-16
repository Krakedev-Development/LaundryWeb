import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { WasherIcon, type WasherState } from './WasherIcon';
import { WASHER_TIMING, useWasherPhase, type WasherPhase } from './washerStore';

const CAPTION: Partial<Record<WasherPhase, string>> = {
  entering: 'Iniciando sesión…',
  washing: 'Preparando tu espacio de trabajo…',
  exiting: 'Listo',
};

const washerState = (phase: WasherPhase): WasherState =>
  phase === 'rejecting' ? 'rejected' : phase === 'idle' ? 'idle' : 'washing';

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Capa de la animación de acceso. Vive sobre el router (se monta en `App`) para sobrevivir al
 * paso de /login a /dashboard. Mientras lava, el resto de la aplicación queda inerte.
 */
export const WasherTransition: React.FC = () => {
  const phase = useWasherPhase();
  const blocking = phase === 'entering' || phase === 'washing';

  useEffect(() => {
    const root = document.getElementById('root');
    if (!root || !blocking) return;
    root.setAttribute('inert', '');
    return () => root.removeAttribute('inert');
  }, [blocking]);

  if (phase === 'idle' || typeof document === 'undefined') return null;

  const covering = phase === 'entering' || phase === 'washing';

  return createPortal(
    <div
      data-washer-phase={phase}
      className={`fixed inset-0 z-[200] flex items-center justify-center ${
        blocking ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      {/* Fondo: el mismo azul profundo del login, para que el cambio sea continuo. */}
      <motion.div
        aria-hidden="true"
        className="surface-deep grain absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: covering ? 1 : 0 }}
        // Al entrar, el fondo llega un poco después para que se vea la tarjeta metiéndose.
        transition={{
          duration: covering ? WASHER_TIMING.enter / 1000 - 0.2 : 0.7,
          delay: covering ? 0.2 : 0,
          ease: 'easeOut',
        }}
      />

      <motion.div
        className="relative flex flex-col items-center"
        initial={{ opacity: 0, scale: 0.7, y: 12 }}
        animate={
          covering
            ? { opacity: 1, scale: 1, y: 0 }
            : phase === 'rejecting' || phase === 'cancelling'
              ? { opacity: 0, scale: 0.9, y: 0 }
              : { opacity: 0, scale: 1.25, y: 0 }
        }
        transition={{
          duration: covering ? WASHER_TIMING.enter / 1000 : WASHER_TIMING.exit / 1000,
          ease: EASE,
        }}
      >
        <div className="relative">
          <div
            aria-hidden="true"
            className="absolute -inset-10 rounded-full bg-sky-400/25 blur-3xl"
          />
          <WasherIcon
            state={washerState(phase)}
            tone="dark"
            open={phase === 'exiting'}
            className="relative w-40 sm:w-52"
          />
        </div>
        <p
          role="status"
          aria-live="polite"
          className="mt-6 text-sm font-semibold tracking-wide text-sky-50"
        >
          {CAPTION[phase] ?? ''}
        </p>
      </motion.div>
    </div>,
    document.body,
  );
};
