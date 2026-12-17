/**
 * Motor de la transición de cierre de sesión: una marea de burbujas sube desde el borde inferior,
 * cubre el dashboard y, al irse hacia arriba, deja ver el login. Se dibuja en un <canvas> con
 * miles de burbujas (sprites precalculados) porque el DOM no aguanta esa cantidad.
 *
 * Línea de tiempo (ms):  cover → hold → reveal → tail
 *  cover : el frente de agua sube de abajo a arriba y lo tapa todo; nacen burbujas en el frente.
 *  hold  : pantalla cubierta; aquí se cierra la sesión y se monta el login por debajo.
 *  reveal: el borde inferior del agua sube y descubre el login de abajo hacia arriba.
 *  tail  : las últimas burbujas terminan de salir por arriba.
 */

export interface BubbleTiming {
  cover: number;
  hold: number;
  reveal: number;
  tail: number;
}

export interface BubbleCallbacks {
  /** Pantalla completamente cubierta: momento de cerrar la sesión. */
  onCovered: () => void;
  /** Terminó todo. */
  onDone: () => void;
}

interface Bubble {
  x0: number;
  x: number;
  y: number;
  r: number;
  vy: number;
  amp: number;
  freq: number;
  ph: number;
  img: HTMLCanvasElement;
}

const MARGIN = 48; // el frente nace y muere fuera de pantalla, con holgura para la onda
const MAX_BUBBLES = 3000;
// Sprites precalculados: 3 tamaños (evita reducir bitmaps grandes) x 3 opacidades (sin tocar globalAlpha).
const SPRITE_SIZES = [24, 48, 96];
const SPRITE_ALPHAS = [0.6, 0.8, 1];
const TINTS: [number, number, number][] = [
  [91, 175, 249], // hielo
  [143, 207, 106], // pistacho (poco frecuente)
];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** Burbuja translúcida con borde azul (visible sobre el fondo claro), aro blanco y brillo. */
function makeSprite(tint: [number, number, number], S: number, alpha: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d')!;
  g.globalAlpha = alpha;
  const m = S / 2;
  const k = S / 96; // los trazos escalan con el sprite
  const r = m - 3 * k;
  const body = g.createRadialGradient(m, m, r * 0.15, m, m, r);
  body.addColorStop(0, 'rgba(255,255,255,0.10)');
  body.addColorStop(0.75, `rgba(${tint[0]},${tint[1]},${tint[2]},0.20)`);
  body.addColorStop(1, `rgba(${tint[0]},${tint[1]},${tint[2]},0.42)`);
  g.fillStyle = body;
  g.beginPath();
  g.arc(m, m, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = `rgba(${Math.round(tint[0] * 0.35)},${Math.round(tint[1] * 0.6 + 40)},${Math.min(255, tint[2])},0.7)`;
  g.lineWidth = Math.max(1, 3 * k);
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = Math.max(0.8, 2 * k);
  g.beginPath();
  g.arc(m, m, r - 3.5 * k, 0, Math.PI * 2);
  g.stroke();
  // Brillo principal (arriba a la izquierda) y reflejo tenue (abajo a la derecha).
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = Math.max(1.2, 5 * k);
  g.lineCap = 'round';
  g.beginPath();
  g.arc(m, m, r * 0.62, Math.PI * 1.08, Math.PI * 1.42);
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.4)';
  g.lineWidth = Math.max(0.8, 3 * k);
  g.beginPath();
  g.arc(m, m, r * 0.62, Math.PI * 0.05, Math.PI * 0.22);
  g.stroke();
  return c;
}

const wave = (x: number, t: number, phase: number) =>
  Math.sin(x * 0.011 + t * 4.6 + phase) * 14 + Math.sin(x * 0.027 - t * 3.1 + phase * 2) * 8;

export function runBubbleTransition(
  canvas: HTMLCanvasElement,
  timing: BubbleTiming,
  cb: BubbleCallbacks,
): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    // Sin canvas no hay animación: se completa el cambio sin efecto.
    cb.onCovered();
    cb.onDone();
    return () => undefined;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let W = 0;
  let H = 0;
  // Degradado del agua: se crea una vez por tamaño de pantalla (size() lo invalida).
  let waterGradient: CanvasGradient | null = null;
  const size = () => {
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    waterGradient = null;
  };
  size();
  window.addEventListener('resize', size);

  // sprites[tinte][tamaño][opacidad]
  const sprites = TINTS.map((tint) =>
    SPRITE_SIZES.map((size) => SPRITE_ALPHAS.map((alpha) => makeSprite(tint, size, alpha))),
  );
  // Menos burbujas en pantallas pequeñas: misma sensación de densidad por área.
  const density = Math.min(1.5, Math.max(0.45, (innerWidth * innerHeight) / (1280 * 780)));

  const bubbles: Bubble[] = [];
  let carry = 0;
  let slowFrames = 0;
  let covered = false;
  let done = false;
  let raf = 0;
  let last = performance.now();
  const start = last;

  const T_HOLD = timing.cover;
  const T_REVEAL = timing.cover + timing.hold;
  const T_END = T_REVEAL + timing.reveal;
  const T_FINISH = T_END + timing.tail;

  const spawn = (yMin: number, yMax: number) => {
    if (bubbles.length >= MAX_BUBBLES) return;
    // Muchas pequeñas y pocas grandes; las grandes suben más rápido (parallax).
    const r = 3 + Math.pow(Math.random(), 2.3) * 36;
    const x0 = Math.random() * (W + 40) - 20;
    bubbles.push({
      x0,
      x: x0,
      y: yMin + Math.random() * (yMax - yMin),
      r,
      vy: (360 + r * 32) * (0.75 + Math.random() * 0.65),
      amp: 3 + Math.random() * 15,
      freq: 0.006 + Math.random() * 0.01,
      ph: Math.random() * Math.PI * 2,
      img: sprites[Math.random() < 0.12 ? 1 : 0][r < 6.5 ? 0 : r < 15 ? 1 : 2][Math.floor(Math.random() * 3)],
    });
  };

  const water = () => {
    if (!waterGradient) {
      waterGradient = ctx.createLinearGradient(0, 0, 0, H);
      waterGradient.addColorStop(0, '#0D3E7C');
      waterGradient.addColorStop(0.55, '#0B2A5C');
      waterGradient.addColorStop(1, '#0A1F44');
    }
    return waterGradient;
  };

  const edgePath = (y: number, t: number, phase: number) => {
    for (let x = 0; x <= W + 12; x += 12) {
      const yy = y + wave(x, t, phase);
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
  };

  const frame = (now: number) => {
    if (done) return;
    const rawDt = (now - last) / 1000;
    const dt = Math.min(0.05, rawDt);
    last = now;
    // Equipo lento: tras varios cuadros largos se siembran la mitad de burbujas nuevas.
    if (rawDt > 0.034) slowFrames++;
    const quality = slowFrames > 6 ? 0.5 : 1;
    const el = now - start;
    const t = el / 1000;

    // Posición de los dos bordes del agua (de abajo hacia arriba).
    const travel = H + MARGIN * 2;
    const front = H + MARGIN - easeInOut(clamp01(el / timing.cover)) * travel;
    const back = H + MARGIN - easeInOut(clamp01((el - T_REVEAL) / timing.reveal)) * travel;

    if (!covered && el >= T_HOLD) {
      covered = true;
      cb.onCovered();
    }

    // Nacimiento de burbujas según la fase.
    let rate = 0;
    let yMin = H;
    let yMax = H + 60;
    if (el < T_HOLD) {
      rate = 1900 * density;
      yMin = front - 10;
      yMax = front + 170;
    } else if (el < T_REVEAL) {
      rate = 400 * density; // sigue el burbujeo desde abajo mientras todo está cubierto
    } else if (el < T_END) {
      rate = 1600 * density;
      yMin = back - 10;
      yMax = back + 170;
    }
    carry += rate * quality * dt;
    while (carry >= 1) {
      carry -= 1;
      spawn(yMin, yMax);
    }
    // Siempre sube algo desde el borde inferior de la pantalla.
    if (el < T_END && Math.random() < 0.7) spawn(H, H + 70);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingQuality = 'low';
    ctx.clearRect(0, 0, W, H);

    // Agua: banda entre el frente (arriba) y el borde posterior (abajo).
    if (front < back) {
      ctx.fillStyle = water();
      ctx.beginPath();
      edgePath(front, t, 0);
      for (let x = W + 12; x >= 0; x -= 12) ctx.lineTo(x, back + wave(x, t, 2.1));
      ctx.closePath();
      ctx.fill();

      // Espuma en el borde que sube (frente) y en el que se va (posterior).
      ctx.lineJoin = 'round';
      for (const [y, ph] of [
        [front, 0],
        [back, 2.1],
      ] as const) {
        if (y < -MARGIN || y > H + MARGIN) continue;
        ctx.beginPath();
        edgePath(y, t, ph);
        ctx.strokeStyle = 'rgba(185,222,255,0.28)';
        ctx.lineWidth = 12;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }

    // Burbujas: ascenso con bamboleo; se descartan al salir por arriba.
    ctx.globalAlpha = el > T_END ? clamp01(1 - (el - T_END) / timing.tail) : 1;
    let write = 0;
    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i];
      b.y -= b.vy * dt;
      if (b.y < -b.r * 2) continue;
      b.x = b.x0 + Math.sin(b.ph + b.y * b.freq) * b.amp;
      ctx.drawImage(b.img, b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      bubbles[write++] = b;
    }
    bubbles.length = write;
    ctx.globalAlpha = 1;

    if (el >= T_FINISH) {
      done = true;
      cb.onDone();
      return;
    }
    raf = requestAnimationFrame(frame);
  };

  raf = requestAnimationFrame(frame);

  return () => {
    done = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', size);
  };
}
