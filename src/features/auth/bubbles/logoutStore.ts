import { useSyncExternalStore } from 'react';
import { session } from '../../../services/auth/session';
import type { BubbleTiming } from './bubbleEngine';

/**
 * Fases de la transición de cierre de sesión (burbujas):
 *  idle      → sin animación.
 *  covering  → la marea de burbujas sube y cubre el dashboard; la app queda inerte.
 *  revealing → ya se cerró la sesión y el login está montado: las burbujas se van hacia arriba y lo
 *              descubren. La interacción vuelve de inmediato, sin esperar a las últimas burbujas.
 */
export type LogoutPhase = 'idle' | 'covering' | 'revealing';

// Tiempos en ms; el motor los toma de esta tabla.
export const LOGOUT_TIMING: BubbleTiming = {
  cover: 1000,
  /** Pantalla cubierta: da tiempo a que el login se monte por debajo. */
  hold: 160,
  reveal: 950,
  tail: 450,
};

let phase: LogoutPhase = 'idle';
const listeners = new Set<() => void>();

const setPhase = (next: LogoutPhase) => {
  phase = next;
  listeners.forEach((l) => l());
};

/** Con "reducir movimiento" el cierre de sesión es inmediato, sin burbujas. */
const reducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const logoutTransition = {
  getPhase: () => phase,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  /** Inicia la transición. Devuelve `false` si no se anima y hay que cerrar la sesión ya. */
  start(): boolean {
    if (phase !== 'idle' || reducedMotion()) return false;
    setPhase('covering');
    return true;
  },

  /** Todo cubierto: ahora sí se cierra la sesión; el guard de rutas lleva a /login. */
  covered() {
    void session.logout();
    setPhase('revealing');
  },

  finish() {
    setPhase('idle');
  },
};

export const useLogoutPhase = () =>
  useSyncExternalStore(logoutTransition.subscribe, logoutTransition.getPhase);
