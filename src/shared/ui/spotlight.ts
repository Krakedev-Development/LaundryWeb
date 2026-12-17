// Luz que sigue al cursor dentro de las tarjetas marcadas con `data-spotlight`.
// Un solo listener delegado en el documento: escribe la posición en variables CSS (--mx, --my)
// que `index.css` usa para pintar el brillo. No hace nada con puntero táctil ni con
// `prefers-reduced-motion`.

let installed = false;

export function installSpotlight() {
  if (installed || typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  installed = true;

  let frame = 0;
  document.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType === 'touch') return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const card = target.closest<HTMLElement>('[data-spotlight]');
      if (!card) return;
      const { clientX, clientY } = event;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${clientX - rect.left}px`);
        card.style.setProperty('--my', `${clientY - rect.top}px`);
      });
    },
    { passive: true },
  );
}
