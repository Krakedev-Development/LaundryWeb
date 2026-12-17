import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { runBubbleTransition } from './bubbleEngine';
import { LOGOUT_TIMING, logoutTransition, useLogoutPhase } from './logoutStore';

/**
 * Capa de la transición de cierre de sesión. Se monta en `App`, sobre el router, para
 * sobrevivir al paso de /dashboard a /login. Mientras dura, el resto de la app queda inerte.
 */
export const BubbleTransition: React.FC = () => {
  const phase = useLogoutPhase();
  const active = phase !== 'idle';
  // Solo se bloquea mientras cubre: al descubrirse el login ya se puede usar.
  const blocking = phase === 'covering';
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const root = document.getElementById('root');
    if (!root || !blocking) return;
    root.setAttribute('inert', '');
    return () => root.removeAttribute('inert');
  }, [blocking]);

  // Una sola corrida por transición: depende de `active`, no de cada cambio de fase.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!active || !canvas) return;
    return runBubbleTransition(canvas, LOGOUT_TIMING, {
      onCovered: logoutTransition.covered,
      onDone: logoutTransition.finish,
    });
  }, [active]);

  if (!active || typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-logout-phase={phase}
      className={`fixed inset-0 z-[200] ${blocking ? 'pointer-events-auto' : 'pointer-events-none'}`}
    >
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
      <p role="status" aria-live="polite" className="sr-only">
        Cerrando sesión…
      </p>
    </div>,
    document.body,
  );
};
