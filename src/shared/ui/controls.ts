// Estilos compartidos de botones y campos de formulario. Úsalos en lugar de copiar clases en cada
// pantalla: así todos los botones y campos de Operaciones se ven y se comportan igual (incluido el
// foco visible para teclado).

/** Contorno de foco visible y consistente para controles interactivos. */
export const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600';

const buttonBase = `inline-flex items-center justify-center gap-2 rounded-full text-xs font-semibold transition-all duration-200 active:scale-[0.97] cursor-pointer disabled:cursor-not-allowed disabled:active:scale-100 ${focusRing}`;

/** Acción principal de la pantalla o del panel (una por contexto). Cápsula con degradado glacier y destello. */
export const btnPrimary = `${buttonBase} btn-sheen bg-gradient-to-b from-primary-bright to-primary px-5 py-2.5 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_1px_2px_rgba(10,31,68,0.25),0_8px_20px_-8px_rgba(21,121,230,0.7)] hover:-translate-y-px hover:from-sky-600 hover:to-primary-hover hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_2px_4px_rgba(10,31,68,0.25),0_12px_28px_-8px_rgba(21,121,230,0.85)] disabled:bg-none disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none disabled:hover:translate-y-0`;

/** Acción secundaria junto a la principal (Reintentar, Escanear QR, Abrir…). */
export const btnSecondary = `${buttonBase} border border-sky-900/12 bg-white/85 px-5 py-2.5 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(10,31,68,0.05)] hover:border-sky-500/50 hover:bg-sky-50 hover:text-primary hover:shadow-[0_6px_18px_-8px_rgba(21,121,230,0.45)] disabled:opacity-50`;

/** Acción secundaria compacta, para filas de tablas y barras de filtros. */
export const btnSecondarySm = `${buttonBase} border border-sky-900/12 bg-white/85 px-3.5 py-1.5 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(10,31,68,0.04)] hover:border-sky-500/50 hover:bg-sky-50 hover:text-primary disabled:opacity-50`;

/** Acción destructiva o irreversible (p. ej. cancelar una solicitud). */
export const btnDanger = `${buttonBase} bg-gradient-to-b from-rose-500 to-rose-700 px-5 py-2.5 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_8px_18px_-8px_rgba(225,29,72,0.6)] hover:from-rose-600 hover:to-rose-800 disabled:opacity-50`;

/** Campo de texto, número, selector o área de texto. */
export const field =
  'mt-1 w-full rounded-xl border border-sky-900/12 bg-white/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-[inset_0_1px_2px_rgba(10,31,68,0.04)] transition-all duration-200 hover:border-sky-500/40 focus:bg-white focus:border-sky-600 focus:outline-none focus:ring-4 focus:ring-sky-500/15';

/** Se suma a `field` cuando el campo tiene un error de validación. */
export const fieldInvalid = 'border-rose-400 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-500/15';
