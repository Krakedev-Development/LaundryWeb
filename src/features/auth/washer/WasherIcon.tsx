import React, { useId } from 'react';
import './washer.css';

export type WasherState = 'idle' | 'washing' | 'rejected';
export type WasherTone = 'light' | 'dark';

interface WasherIconProps {
  /** `idle`: reposo · `washing`: lavando (tambor, agua, burbujas) · `rejected`: sacudida de rechazo. */
  state?: WasherState;
  /** `dark` se usa sobre fondos oscuros: el marco pasa de azul marino a blanco hielo. */
  tone?: WasherTone;
  /** La puerta se abre (escala y desvanece el cristal); lo usa la animación de salida. */
  open?: boolean;
  className?: string;
}

const CX = 80;
const CY = 112;

/**
 * Lavadora del logo de CFL Laundry en SVG, con el tambor como grupo propio para poder animarlo.
 * Es decorativa: el estado se comunica con texto aparte (aria-live), por eso va oculta a lectores.
 */
export const WasherIcon: React.FC<WasherIconProps> = ({
  state = 'idle',
  tone = 'light',
  open = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const clipId = `washer-clip-${uid}`;
  const waterId = `washer-water-${uid}`;
  const bodyId = `washer-body-${uid}`;
  const frame = tone === 'dark' ? '#EAF6FF' : '#0D3E7C';

  return (
    <svg
      viewBox="0 0 160 210"
      aria-hidden="true"
      focusable="false"
      data-washer-state={state}
      data-washer-open={open ? 'true' : 'false'}
      className={`washer ${className}`}
    >
      <defs>
        <linearGradient id={bodyId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F6F9FC" />
          <stop offset="1" stopColor="#DDE6EF" />
        </linearGradient>
        <linearGradient id={waterId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5BAFF9" />
          <stop offset="1" stopColor="#1579E6" />
        </linearGradient>
        <clipPath id={clipId}>
          <circle cx={CX} cy={CY} r="37" />
        </clipPath>
      </defs>

      <g className="washer-body">
        {/* Cuerpo */}
        <rect x="16" y="22" width="126" height="168" rx="7" fill={`url(#${bodyId})`} />

        {/* Marco azul: dos ángulos enfrentados, como en el logo */}
        <path
          d="M30 19 H145 V172"
          fill="none"
          stroke={frame}
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M13 42 V193 H132"
          fill="none"
          stroke={frame}
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Punto del panel */}
        <circle cx="122" cy="40" r="4.5" fill="#7A7F87" />

        {/* Hoja */}
        <g className="washer-leaf">
          <path
            d="M20 40 C20 26 33 17 49 18 C49 33 39 44 20 40 Z"
            fill="#8FCF6A"
            stroke="#5B8F43"
            strokeWidth="1.2"
          />
          <path d="M23 38 C30 33 38 27 46 21" fill="none" stroke="#2E5D2C" strokeWidth="1.2" strokeLinecap="round" />
        </g>

        {/* Anillo turquesa exterior de la puerta */}
        <circle cx={CX} cy={CY} r="55" fill="none" stroke="#3FB4C6" strokeWidth="1.6" opacity="0.85" />

        {/* Puerta */}
        <g className="washer-door">
          <circle cx={CX} cy={CY} r="46" fill="#F8FBFE" />

          {/* Interior del tambor (recortado al cristal) */}
          <g clipPath={`url(#${clipId})`}>
            <circle cx={CX} cy={CY} r="37" fill="#EAF6FF" />

            {/* Agua: sube al lavar y ondula */}
            <g className="washer-water">
              <g className="washer-wave">
                <path
                  d="M-80 0 Q-60 -7 -40 0 T0 0 T40 0 T80 0 T120 0 T160 0 T200 0 T240 0 V90 H-80 Z"
                  fill={`url(#${waterId})`}
                  opacity="0.92"
                />
              </g>
            </g>

            {/* Estelas circulares del lavado */}
            <g className="washer-swirl">
              <circle
                cx={CX}
                cy={CY}
                r="29"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray="34 148"
                opacity="0.85"
              />
              <circle
                cx={CX}
                cy={CY}
                r="19"
                fill="none"
                stroke="#BDE4FF"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeDasharray="22 98"
                opacity="0.9"
              />
            </g>

            {/* Burbujas */}
            <g className="washer-bubbles">
              <circle className="washer-bubble b1" cx="68" cy="124" r="4.2" fill="#3FB4C6" />
              <circle className="washer-bubble b2" cx="84" cy="130" r="2.8" fill="#6FCBD8" />
              <circle className="washer-bubble b3" cx="94" cy="118" r="3.4" fill="#3FB4C6" />
              <circle className="washer-bubble b4" cx="76" cy="104" r="2.2" fill="#8FDDE8" />
              <circle className="washer-bubble b5" cx="90" cy="100" r="1.8" fill="#6FCBD8" />
            </g>

            {/* Brillo del cristal */}
            <path
              d="M52 96 A32 32 0 0 1 72 78"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="3"
              strokeLinecap="round"
              opacity="0.7"
            />
          </g>

          {/* Aro de la puerta: "C" abierta hacia la derecha, como en el logo */}
          <circle
            cx={CX}
            cy={CY}
            r="42"
            fill="none"
            stroke="#0D3E7C"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray="228 36"
            transform={`rotate(-38 ${CX} ${CY})`}
          />
        </g>
      </g>
    </svg>
  );
};
