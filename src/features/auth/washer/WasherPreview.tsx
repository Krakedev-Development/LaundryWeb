import React, { useState } from 'react';
import { WasherIcon, type WasherState } from './WasherIcon';

const STATES: { id: WasherState; label: string }[] = [
  { id: 'idle', label: 'Reposo' },
  { id: 'washing', label: 'Lavando' },
  { id: 'rejected', label: 'Rechazo' },
];

/** Página temporal (solo DEV) para revisar la lavadora antes de integrarla al login. */
export const WasherPreview: React.FC = () => {
  const [state, setState] = useState<WasherState>('washing');
  const [open, setOpen] = useState(false);
  const [replay, setReplay] = useState(0);

  return (
    <div className="min-h-screen bg-[#F3F8FD] p-8 text-ink">
      <h1 className="text-xl font-bold">Lavadora — vista previa</h1>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {STATES.map((s) => (
          <button
            key={s.id}
            type="button"
            data-testid={`state-${s.id}`}
            onClick={() => {
              setState(s.id);
              setReplay((n) => n + 1);
            }}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${
              state === s.id ? 'border-primary bg-primary text-white' : 'border-sky-900/15 bg-white'
            }`}
          >
            {s.label}
          </button>
        ))}
        <label className="ml-4 flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} />
          Puerta abierta
        </label>
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <div className="flex items-center justify-center rounded-3xl border border-sky-900/10 bg-white p-10">
          <WasherIcon key={`l${replay}`} state={state} tone="light" open={open} className="w-56" />
        </div>
        <div className="surface-deep grain flex items-center justify-center rounded-3xl p-10">
          <WasherIcon key={`d${replay}`} state={state} tone="dark" open={open} className="w-56" />
        </div>
      </div>

      <div className="mt-6 flex items-end gap-6">
        <WasherIcon state={state} tone="light" className="w-12" />
        <WasherIcon state={state} tone="light" className="w-20" />
        <WasherIcon state={state} tone="light" className="w-32" />
      </div>
    </div>
  );
};
