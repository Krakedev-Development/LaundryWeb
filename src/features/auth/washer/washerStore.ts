import { useSyncExternalStore } from 'react';

/**
 * Fases de la animación de acceso (lavadora):
 *  idle      → sin animación.
 *  entering  → el contenido del login se mete en la lavadora (la petición ya va en vuelo).
 *  washing   → lavado circular mientras se confirma la sesión y carga el dashboard.
 *  rejecting → credenciales rechazadas: la lavadora se sacude y el login vuelve.
 *  cancelling→ el acceso sigue en otro paso (p. ej. cambio de contraseña): la lavadora se retira sin sacudirse.
 *  exiting   → el dashboard sale de la lavadora.
 */
export type WasherPhase =
  | 'idle'
  | 'entering'
  | 'washing'
  | 'rejecting'
  | 'cancelling'
  | 'exiting';

// Tiempos en ms. Se ajustan aquí; el resto de la animación los toma de esta tabla.
export const WASHER_TIMING = {
  enter: 550,
  /** Lavado mínimo para que se aprecie, aunque todo esté listo antes. */
  minWash: 1500,
  /** Tope de espera: si el dashboard aún no termina de cargar, sale con sus skeletons. */
  maxWash: 3000,
  reject: 650,
  exit: 1200,
} as const;

let phase: WasherPhase = 'idle';
let loginOk = false;
let dashboardReady = false;
let washStartedAt = 0;
/** El overlay ya cubrió la pantalla (hubo lavado): decide qué capa retira la lavadora al cancelar. */
let covered = false;
let timers: ReturnType<typeof setTimeout>[] = [];
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

const clearTimers = () => {
  timers.forEach(clearTimeout);
  timers = [];
};

const later = (fn: () => void, ms: number) => {
  timers.push(setTimeout(fn, ms));
};

const setPhase = (next: WasherPhase) => {
  phase = next;
  emit();
};

/** Con "reducir movimiento" no hay animación: el acceso funciona como siempre. */
const reducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function beginWashing() {
  if (phase !== 'entering') return;
  washStartedAt = Date.now();
  covered = true;
  setPhase('washing');
  later(evaluateExit, WASHER_TIMING.minWash);
  later(evaluateExit, WASHER_TIMING.maxWash);
}

/** Sale del lavado cuando hay sesión y (dashboard listo o tope de espera), pasado el mínimo. */
function evaluateExit() {
  if (phase !== 'washing' || !loginOk) return;
  const elapsed = Date.now() - washStartedAt;
  if (elapsed < WASHER_TIMING.minWash) return;
  if (!dashboardReady && elapsed < WASHER_TIMING.maxWash) return;
  clearTimers();
  setPhase('exiting');
  later(reset, WASHER_TIMING.exit);
}

function reset() {
  clearTimers();
  loginOk = false;
  dashboardReady = false;
  covered = false;
  setPhase('idle');
}

export const washerTransition = {
  getPhase: () => phase,
  hasCovered: () => covered,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  /** Al enviar el login. Devuelve `false` si no se anima (movimiento reducido o ya en curso). */
  start(): boolean {
    if (phase !== 'idle' || reducedMotion()) return false;
    loginOk = false;
    dashboardReady = false;
    setPhase('entering');
    later(beginWashing, WASHER_TIMING.enter);
    return true;
  },

  /** La API confirmó la sesión. */
  succeed() {
    if (phase === 'idle') return;
    loginOk = true;
    evaluateExit();
  },

  /** La API rechazó el acceso: se cancela la animación y vuelve el formulario. */
  reject() {
    if (phase === 'idle') return;
    clearTimers();
    loginOk = false;
    setPhase('rejecting');
    later(reset, WASHER_TIMING.reject);
  },

  /** El acceso continúa en un paso que no es el dashboard: la lavadora se retira sin rechazo. */
  cancel() {
    if (phase === 'idle') return;
    clearTimers();
    loginOk = false;
    setPhase('cancelling');
    later(reset, WASHER_TIMING.reject);
  },

  /** El dashboard terminó su primera carga. */
  markReady() {
    if (phase === 'idle' || dashboardReady) return;
    dashboardReady = true;
    evaluateExit();
  },
};

export const useWasherPhase = () =>
  useSyncExternalStore(washerTransition.subscribe, washerTransition.getPhase);
