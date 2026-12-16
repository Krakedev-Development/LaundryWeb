import React from 'react';
import { WasherIcon, type WasherState } from './WasherIcon';

interface WasherStageProps {
  state: WasherState;
  open?: boolean;
  /** Texto bajo la lavadora. En la capa de entrada va oculto a lectores (la otra capa lo anuncia). */
  caption?: string;
  captionLive?: boolean;
}

/**
 * Lavadora con su halo y su leyenda, centrada en pantalla. La usan tanto la capa de entrada
 * (dentro del login) como el overlay: deben quedar idénticas para que el relevo no se note.
 */
export const WasherStage: React.FC<WasherStageProps> = ({
  state,
  open = false,
  caption = '',
  captionLive = true,
}) => (
  <div className="relative flex flex-col items-center">
    <div className="relative">
      <div aria-hidden="true" className="absolute -inset-10 rounded-full bg-sky-400/25 blur-3xl" />
      <WasherIcon state={state} tone="dark" open={open} className="relative w-40 sm:w-52" />
    </div>
    <p
      {...(captionLive ? { role: 'status', 'aria-live': 'polite' as const } : { 'aria-hidden': true })}
      className="mt-6 min-h-5 text-sm font-semibold tracking-wide text-sky-50"
    >
      {caption}
    </p>
  </div>
);
