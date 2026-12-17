import { WASHER_TIMING } from './washerStore';

// La puerta de la lavadora queda unos px por encima del centro: el bloque lavadora + leyenda va
// centrado en pantalla y la puerta está en la parte alta de la lavadora.
const DOOR_OFFSET_Y = -14;

/** Bloques de cada grupo marcado con `data-emerge-children`, sin contar los que son grupos. */
function groupChildren(root: HTMLElement): HTMLElement[] {
  const out: HTMLElement[] = [];
  root.querySelectorAll<HTMLElement>('[data-emerge-children]').forEach((group) => {
    Array.from(group.children).forEach((child) => {
      if (child instanceof HTMLElement && !child.hasAttribute('data-emerge-children')) out.push(child);
    });
  });
  return out;
}

/**
 * Salida de la lavadora: el espacio de trabajo se revela en un círculo que crece desde la puerta y
 * cada bloque (menú, barra superior, tarjetas) sale desde ella, escalonado. Usa la Web Animations
 * API sobre los elementos existentes: al terminar no queda ningún estilo.
 */
export function playEmerge(root: HTMLElement) {
  if (typeof root.animate !== 'function') return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const cx = w / 2;
  const cy = h / 2 + DOOR_OFFSET_Y;
  const total = WASHER_TIMING.exit;
  // Todos los tiempos se definieron para exit = 1200 ms y escalan con él.
  const k = total / 1200;

  // 1) Revelado circular desde la puerta. El radio final cubre toda la pantalla.
  root.animate(
    [
      { clipPath: `circle(0px at ${cx}px ${cy}px)` },
      { clipPath: `circle(${Math.hypot(w, h)}px at ${cx}px ${cy}px)` },
    ],
    { duration: total * 0.85, easing: 'cubic-bezier(0.55, 0, 0.4, 1)', fill: 'backwards' },
  );

  // 2) Cada bloque viaja desde la puerta hasta su sitio: primero el marco (menú y barra
  // superior) y después el contenido, escalonado.
  const shell = [root.querySelector<HTMLElement>('#app-sidebar'), root.querySelector<HTMLElement>('header')].filter(
    (el): el is HTMLElement => !!el,
  );
  const body = groupChildren(root);
  const step = Math.min(60, 330 / Math.max(body.length, 1)) * k;

  const fly = (el: HTMLElement, delay: number) => {
    const rect = el.getBoundingClientRect();
    // Lo que no se ve (p. ej. el menú fuera de pantalla en móvil) no necesita viajar.
    if (rect.width === 0 || rect.height === 0 || rect.right <= 0 || rect.left >= w || rect.bottom <= 0 || rect.top >= h) return;
    const dx = cx - (rect.left + rect.width / 2);
    const dy = cy - (rect.top + rect.height / 2);
    el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(0.04)`, opacity: 0 },
        { opacity: 1, offset: 0.35 },
        { transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
      ],
      { duration: 650 * k, delay, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' },
    );
  };

  shell.forEach((el, i) => fly(el, i * 40 * k));
  body.forEach((el, i) => fly(el, 90 * k + i * step));
}