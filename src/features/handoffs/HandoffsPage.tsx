import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ScanLine } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { btnPrimary, btnSecondary, field } from '../../shared/ui/controls';
import { CameraScannerModal } from './CameraScannerModal';
import { PendingMovements } from './PendingMovements';
import { usePendingMovements } from './usePendingMovements';
import {
  QUEUES,
  QR,
  interpretScan,
  solLabel,
  type MovementRow,
  type MovementQueue,
  type QueueKey,
} from './model';
import './handoffs.css';
export { QUEUES, interpretScan } from './model';
export type { ScanResult } from './model';

export function HandoffsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [view, setView] = useState(() => {
    const saved = location.state?.handoffsView;
    return {
      active: (QUEUES.some((q) => q.status === saved?.active)
        ? saved.active
        : QUEUES[0].status) as QueueKey,
      facilityId: typeof saved?.facilityId === 'string' ? saved.facilityId : '',
      search: typeof saved?.search === 'string' ? saved.search : '',
    };
  });
  const { active, facilityId, search } = view;
  const queue = usePendingMovements();
  const [input, setInput] = useState('');
  const [pendingCode, setPendingCode] = useState('');
  const [confirming, setConfirming] = useState<{
    row: MovementRow;
    queue: MovementQueue;
  } | null>(null);
  const [scanError, setScanError] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const scanRef = useRef<HTMLInputElement>(null);
  const reviewRef = useRef<HTMLDivElement>(null);
  const reviewOrigin = useRef<HTMLElement | null>(null);
  const navigating = useRef(false);
  // Atomic local updates avoid losing a tab when multiple controls change before history commits.
  // History stores only presentation context so browser Back can restore it without exposing codes.
  useEffect(() => {
    navigate(
      { pathname: location.pathname, search: location.search },
      {
        replace: true,
        state: { ...location.state, handoffsView: view },
      },
    );
  }, [view, navigate, location.pathname, location.search]);
  const updateContext = (key: string, value: string) => {
    setConfirming(null);
    setView((current) => ({ ...current, [key]: value }));
  };
  const focusInput = () =>
    requestAnimationFrame(() => scanRef.current?.focus());
  const openOrder = (orderId: string, code = '', type = '') => {
    if (navigating.current) return;
    navigating.current = true;
    const query = new URLSearchParams();
    if (code) query.set('custodia', code);
    if (type) query.set('traspaso', type);
    navigate(`/operations/orders/${orderId}${query.size ? `?${query}` : ''}`);
  };
  const submit = (value: string) => {
    if (navigating.current) return;
    const result = interpretScan(value);
    setCameraOpen(false);
    if (result.kind === 'error') {
      setScanError(result.message);
      focusInput();
      return;
    }
    setScanError('');
    setConfirming(null);
    if (result.kind === 'qr') {
      openOrder(result.orderId, result.raw, result.raw.match(QR)?.[2]);
      return;
    }
    setPendingCode(result.code);
    setInput('');
    focusInput();
  };
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit(input);
  };
  const choose = (row: MovementRow, movement: MovementQueue) => {
    if (pendingCode) {
      reviewOrigin.current = document.activeElement as HTMLElement;
      setConfirming({ row, queue: movement });
    } else openOrder(row.id, '', movement.type);
  };
  useEffect(() => {
    if (confirming) reviewRef.current?.focus();
  }, [confirming]);
  const cancelReview = () => {
    setConfirming(null);
    requestAnimationFrame(() => reviewOrigin.current?.focus());
  };
  const selectedAvailable =
    !!confirming &&
    queue.rows[confirming.queue.status].some(
      (row) => row.id === confirming.row.id,
    );
  return (
    <div className="operations-visual-theme handoffs-page space-y-4">
      <PageHeader
        title="Recepción y retiros"
        subtitle="Identifica los movimientos de prendas y accede a su validación."
      />
      <section className="handoff-quick" aria-labelledby="handoff-quick-title">
        <div className="handoff-quick-main">
          <div className="handoff-quick-heading">
            <h2
              id="handoff-quick-title"
              className="text-base font-semibold text-ink"
            >
              Validación rápida
            </h2>
            <p className="mt-1 text-xs text-subtle">
              Escanea un QR o ingresa el código de 6 dígitos.
            </p>
          </div>
          <form onSubmit={onSubmit} className="handoff-scan-form">
            <label className="min-w-0 flex-1" htmlFor="handoff-scan">
              <span className="sr-only">QR o código de 6 dígitos</span>
              <input
                id="handoff-scan"
                ref={scanRef}
                className={`${field} !mt-0`}
                value={input}
                autoComplete="off"
                spellCheck={false}
                placeholder="Ingresar código o leer QR…"
                aria-invalid={!!scanError}
                aria-describedby={
                  scanError ? 'handoff-scan-error' : 'handoff-scan-help'
                }
                onChange={(e) => {
                  setInput(e.target.value);
                  setScanError('');
                }}
              />
            </label>
            <button
              type="submit"
              className={btnPrimary}
              disabled={!input.trim()}
            >
              Continuar
            </button>
            <button
              type="button"
              className={btnSecondary}
              onClick={() => setCameraOpen(true)}
            >
              <ScanLine aria-hidden="true" className="size-4" />
              Escanear con cámara
            </button>
          </form>
        </div>
        <p id="handoff-scan-help" className="mt-3 text-xs text-subtle">
          Puedes utilizar un lector QR externo y pulsar Enter. La validación se
          completa en el detalle de la solicitud.
        </p>
        {scanError && (
          <p
            id="handoff-scan-error"
            role="alert"
            className="mt-3 text-sm text-rose-700"
          >
            {scanError}
          </p>
        )}
        {pendingCode && (
          <div role="status" className="handoff-code-ready">
            <span>
              Código <strong className="font-mono">{pendingCode}</strong> listo.
              Elige la solicitud en la bandeja para validarlo en su detalle.
            </span>
            <button
              type="button"
              className="cursor-pointer font-semibold underline"
              onClick={() => {
                setPendingCode('');
                setConfirming(null);
                focusInput();
              }}
            >
              Descartar código
            </button>
          </div>
        )}
        {confirming && (
          <div
            ref={reviewRef}
            tabIndex={-1}
            role="group"
            aria-label="Confirmar la solicitud"
            className="handoff-code-review"
          >
            <h3 className="font-semibold text-ink">Confirmar la solicitud</h3>
            <p className="mt-2">
              Vas a validar el código{' '}
              <strong className="font-mono">{pendingCode}</strong> en{' '}
              <strong>{solLabel(confirming.row)}</strong> ·{' '}
              {confirming.row.customer?.user?.name ?? 'Cliente'} (
              {confirming.queue.title}).
            </p>
            <p className="mt-2 text-xs text-amber-900">
              Si el código no es de esta solicitud, el intento fallido cuenta y
              el traspaso puede quedar bloqueado. Verifica la solicitud con
              quien entrega antes de seguir.
            </p>
            {!selectedAvailable && !queue.refreshing && (
              <p role="alert" className="mt-2 text-xs text-rose-700">
                Esta solicitud ya no se encuentra disponible para el movimiento
                seleccionado.
              </p>
            )}
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <button
                className={btnSecondary}
                type="button"
                onClick={cancelReview}
              >
                Cancelar
              </button>
              <button
                type="button"
                className={btnPrimary}
                disabled={
                  !selectedAvailable || queue.refreshing || !!queue.error
                }
                onClick={() => {
                  if (!selectedAvailable || queue.refreshing || queue.error)
                    return;
                  const { row, queue: movement } = confirming;
                  const code = pendingCode;
                  setConfirming(null);
                  setPendingCode('');
                  openOrder(row.id, code, movement.type);
                }}
              >
                Validar en {solLabel(confirming.row)}
              </button>
            </div>
          </div>
        )}
      </section>
      <PendingMovements
        {...queue}
        active={active}
        onTab={(value) => updateContext('active', value)}
        search={search}
        onSearch={(value) => updateContext('search', value)}
        facilityId={facilityId}
        onFacility={(value) => updateContext('facilityId', value)}
        onRefresh={() => void queue.load()}
        onChoose={choose}
      />
      {cameraOpen && (
        <CameraScannerModal
          onClose={() => setCameraOpen(false)}
          onManual={() => {
            setCameraOpen(false);
            focusInput();
          }}
          onRead={submit}
        />
      )}
    </div>
  );
}
