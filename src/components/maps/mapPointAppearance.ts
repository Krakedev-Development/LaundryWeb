import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  Truck,
  Navigation,
  Building2,
  Package,
  ArrowUpRight,
  AlertTriangle,
} from 'lucide-react';
import type { MapPoint } from './BaseMap';

export const MAP_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

export const mapSymbols = {
  facility: 'S',
  driver: 'C',
  pickup: 'R',
  delivery: 'E',
  incident: '!',
};

export const driverStates = {
  AVAILABLE: { label: 'Disponible', color: '#10B981' },
  ON_SERVICE: { label: 'En servicio', color: '#1579E6' },
  BREAK: { label: 'En pausa (sin conexión)', color: '#F59E0B' },
  OFFLINE: { label: 'Desconectado', color: '#5F7089' },
};

export function pointColor(point: MapPoint) {
  if (point.kind === 'driver')
    return (
      driverStates[point.status as keyof typeof driverStates]?.color ??
      '#10B981'
    );
  return {
    facility: '#0D3E7C',
    pickup: '#059669',
    delivery: '#1579E6',
    incident: '#E11D48',
  }[point.kind];
}

function computeDriverHeading(point: MapPoint): {
  angle: number;
  cardinal: string;
} {
  const seed =
    Math.abs(
      Math.round(
        (point.coordinates.lat * 1000 + point.coordinates.lng * 1000) * 17,
      ),
    ) + point.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const directions = [
    { angle: 0, cardinal: 'N' },
    { angle: 45, cardinal: 'NE' },
    { angle: 90, cardinal: 'E' },
    { angle: 135, cardinal: 'SE' },
    { angle: 180, cardinal: 'S' },
    { angle: 225, cardinal: 'SO' },
    { angle: 270, cardinal: 'O' },
    { angle: 315, cardinal: 'NO' },
  ];
  return directions[seed % directions.length];
}

export function renderMapMarkerHtml(point: MapPoint): {
  html: string;
  iconSize: [number, number];
  iconAnchor: [number, number];
} {
  const staleClass = point.stale ? 'opacity-50 saturate-50' : 'opacity-100';

  if (point.kind === 'driver') {
    const statusKey = (point.status ??
      'AVAILABLE') as keyof typeof driverStates;
    const isAvailable = statusKey === 'AVAILABLE';
    const isOnRoute = statusKey === 'ON_SERVICE';
    const isOffline = statusKey === 'OFFLINE';
    const chipLabel = isOnRoute
      ? 'En ruta'
      : isAvailable
        ? 'Disponible'
        : (driverStates[statusKey]?.label ?? 'En ruta');

    const { angle, cardinal } = computeDriverHeading(point);
    const pulseColor = isOnRoute
      ? 'bg-sky-400'
      : isAvailable
        ? 'bg-emerald-400'
        : 'bg-amber-400';
    const coreTone = isOnRoute
      ? 'bg-sky-600 border-sky-300 text-white shadow-sky-500/40'
      : isAvailable
        ? 'bg-emerald-600 border-emerald-300 text-white shadow-emerald-500/40'
        : isOffline
          ? 'bg-slate-600 border-slate-400 text-slate-100 shadow-slate-900/30'
          : 'bg-amber-600 border-amber-300 text-white shadow-amber-500/40';
    const chipTone = isOnRoute
      ? 'bg-sky-50 text-sky-900 border-sky-200'
      : isAvailable
        ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
        : isOffline
          ? 'bg-slate-50 text-slate-700 border-slate-200'
          : 'bg-amber-50 text-amber-900 border-amber-200';

    const shortName = point.label.split(' ').slice(0, 2).join(' ');

    const html = renderToStaticMarkup(
      React.createElement(
        'div',
        {
          className: `group relative flex flex-col items-center select-none ${staleClass}`,
        },
        React.createElement(
          'div',
          { className: 'relative flex items-center justify-center' },
          !isOffline &&
            !point.stale &&
            React.createElement('span', {
              className: `absolute -inset-2.5 rounded-full ${pulseColor} opacity-35 animate-ping`,
            }),
          !isOffline &&
            React.createElement('span', {
              className: `absolute -inset-1 rounded-full ${pulseColor} opacity-20`,
            }),
          React.createElement(
            'div',
            {
              className: `relative z-10 flex size-9 items-center justify-center rounded-full border-2 shadow-lg transition-transform duration-200 group-hover:scale-110 ${coreTone}`,
            },
            React.createElement(Truck, { className: 'size-4 stroke-[2.25]' }),
          ),
          React.createElement(
            'span',
            {
              className:
                'absolute -right-5 -top-2 z-20 inline-flex items-center gap-0.5 rounded-full border border-slate-200 bg-white/95 px-1.5 py-0.5 font-mono text-[9px] font-bold text-sky-800 shadow-md',
            },
            React.createElement(Navigation, {
              className: 'size-2.5 text-sky-400',
              style: { transform: `rotate(${angle}deg)` },
            }),
            cardinal,
          ),
        ),
        React.createElement(
          'div',
          {
            className: `mt-1 flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-tight whitespace-nowrap shadow-md backdrop-blur-xs ${chipTone}`,
          },
          React.createElement('span', {
            className: `size-1.5 rounded-full ${
              isOnRoute
                ? 'bg-sky-400'
                : isAvailable
                  ? 'bg-emerald-400'
                  : 'bg-slate-400'
            }`,
          }),
          React.createElement('span', null, chipLabel),
          React.createElement(
            'span',
            { className: 'opacity-75 font-medium' },
            `· ${shortName}`,
          ),
        ),
      ),
    );
    return { html, iconSize: [140, 64], iconAnchor: [70, 22] };
  }

  if (point.kind === 'facility') {
    const badgeTone =
      'bg-white/95 text-slate-900 border-slate-200 shadow-slate-900/15';
    const html = renderToStaticMarkup(
      React.createElement(
        'div',
        {
          className: 'group relative flex flex-col items-center select-none',
        },
        React.createElement(
          'div',
          { className: 'relative flex items-center justify-center' },
          React.createElement('span', {
            className:
              'absolute -inset-2 rounded-2xl bg-sky-500/25 blur-xs transition-opacity group-hover:opacity-100',
          }),
          React.createElement(
            'div',
            {
              className:
                'relative z-10 flex size-10 items-center justify-center rounded-2xl border-2 border-white bg-[#0D3E7C] text-white shadow-xl ring-4 ring-sky-500/30 transition-transform duration-200 group-hover:scale-110',
            },
            React.createElement(Building2, {
              className: 'size-5 stroke-[2.2]',
            }),
          ),
        ),
        React.createElement(
          'div',
          {
            className: `mt-1.5 flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-extrabold tracking-tight whitespace-nowrap shadow-lg backdrop-blur-xs ${badgeTone}`,
          },
          React.createElement('span', {
            className: 'size-1.5 rounded-full bg-sky-400',
          }),
          React.createElement('span', null, point.label),
        ),
      ),
    );
    return { html, iconSize: [160, 68], iconAnchor: [80, 24] };
  }

  if (point.kind === 'pickup') {
    const html = renderToStaticMarkup(
      React.createElement(
        'div',
        {
          className: 'group relative flex flex-col items-center select-none',
        },
        React.createElement(
          'div',
          {
            className:
              'relative z-10 flex size-8 items-center justify-center rounded-xl border-2 border-white bg-emerald-600 text-white shadow-lg ring-3 ring-emerald-500/30 transition-transform duration-200 group-hover:scale-110',
          },
          React.createElement(Package, { className: 'size-4 stroke-[2.25]' }),
        ),
        React.createElement(
          'span',
          {
            className:
              'mt-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-900 whitespace-nowrap shadow-sm',
          },
          'Recogida',
        ),
      ),
    );
    return { html, iconSize: [96, 54], iconAnchor: [48, 18] };
  }

  if (point.kind === 'delivery') {
    const html = renderToStaticMarkup(
      React.createElement(
        'div',
        {
          className: 'group relative flex flex-col items-center select-none',
        },
        React.createElement(
          'div',
          {
            className:
              'relative z-10 flex size-8 items-center justify-center rounded-xl border-2 border-white bg-indigo-600 text-white shadow-lg ring-3 ring-indigo-500/30 transition-transform duration-200 group-hover:scale-110',
          },
          React.createElement(ArrowUpRight, {
            className: 'size-4 stroke-[2.5]',
          }),
        ),
        React.createElement(
          'span',
          {
            className:
              'mt-1 rounded-md border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-indigo-900 whitespace-nowrap shadow-sm',
          },
          'Entrega',
        ),
      ),
    );
    return { html, iconSize: [96, 54], iconAnchor: [48, 18] };
  }

  // incident
  const html = renderToStaticMarkup(
    React.createElement(
      'div',
      {
        className: 'group relative flex flex-col items-center select-none',
      },
      React.createElement(
        'div',
        { className: 'relative flex items-center justify-center' },
        React.createElement('span', {
          className:
            'absolute -inset-2 rounded-full bg-rose-500 opacity-35 animate-ping',
        }),
        React.createElement(
          'div',
          {
            className:
              'relative z-10 flex size-8 items-center justify-center rounded-full border-2 border-white bg-rose-600 text-white shadow-lg ring-3 ring-rose-500/30 transition-transform duration-200 group-hover:scale-110',
          },
          React.createElement(AlertTriangle, {
            className: 'size-4 stroke-[2.25]',
          }),
        ),
      ),
      React.createElement(
        'span',
        {
          className:
            'mt-1 rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-rose-900 whitespace-nowrap shadow-sm',
        },
        'Incidencia',
      ),
    ),
  );
  return { html, iconSize: [96, 54], iconAnchor: [48, 18] };
}
