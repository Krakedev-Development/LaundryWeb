import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { WasherStage } from './WasherStage';
import type { WasherState } from './WasherIcon';
import {
  WASHER_TIMING,
  useWasherPhase,
  washerTransition,
  type WasherPhase,
} from './washerStore';

const CAPTION: Partial<Record<WasherPhase, string>> = {
  washing: 'Preparando tu espacio de trabajo…',
  exiting: 'Listo',
};

const washerState = (phase: WasherPhase): WasherState =>
  phase === 'rejecting' ? 'rejected' : phase === 'idle' ? 'idle' : 'washing';

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Capa del lavado. Vive sobre el router (se monta en `App`) para sobrevivir al paso de /login a
 * /dashboard. La entrada (la tarjeta metiéndose) ocurre dentro del login, con su propia lavadora
 * detrás de la tarjeta; este overlay toma el relevo al empezar el lavado, con la misma imagen en
 * el mismo sitio. Mientras lava, el resto de la aplicación queda inerte.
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

  // Antes de lavar no hay overlay (la entrada vive en el login). Si se rechaza o cancela sin
  // haber llegado a lavar, tampoco: lo retira la lavadora del login.
  const visible =
    phase === 'washing' ||
    phase === 'exiting' ||
    ((phase === 'rejecting' || phase === 'cancelling') && washerTransition.hasCovered());
  if (!visible || typeof document === 'undefined') return null;

  const covering = phase === 'washing';

  return createPortal(
    <div
      data-washer-phase={phase}
      className={`fixed inset-0 z-[200] flex items-center justify-center ${
        covering ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      {/* Fondo: el mismo azul profundo del login, para que el cambio sea continuo. */}
      <motion.div
        aria-hidden="true"
        className="surface-deep grain absolute inset-0"
        initial={false}
        // En la salida el fondo se queda: el espacio de trabajo lo va cubriendo en círculo.
        animate={{ opacity: phase === 'rejecting' || phase === 'cancelling' ? 0 : 1 }}
        transition={{ duration: 0.7, ease: 'easeOut' }}
      />

      <motion.div
        initial={false}
        animate={
          covering
            ? { opacity: 1, scale: 1 }
            : phase === 'exiting'
              ? { opacity: 1, scale: 1.1 }
              : { opacity: 0, scale: 0.9 }
        }
        transition={{ duration: WASHER_TIMING.exit / 1000, ease: EASE }}
      >
        <WasherStage
          state={washerState(phase)}
          open={phase === 'exiting'}
          caption={CAPTION[phase] ?? ''}
        />
      </motion.div>
    </div>,
    document.body,
  );
};
