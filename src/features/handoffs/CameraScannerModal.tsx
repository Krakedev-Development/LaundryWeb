import { useEffect, useState } from 'react';
import { ScanLine } from 'lucide-react';
import { Modal } from '../../shared/ui/Modal';
import { btnSecondary, btnSecondarySm } from '../../shared/ui/controls';
import { useQrScanner } from '../custody/useQrScanner';

export function CameraScannerModal({
  onClose,
  onManual,
  onRead,
}: {
  onClose(): void;
  onManual(): void;
  onRead(value: string): void;
}) {
  const [error, setError] = useState('');
  const [detected, setDetected] = useState(false);
  const scanner = useQrScanner(
    (value) => {
      setDetected(true);
      onRead(value);
    },
    (reason) => {
      const name = reason instanceof Error ? reason.name : '';
      setError(
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'No se dispone de acceso a la cámara. Permite el acceso o ingresa el código manualmente.'
          : name === 'NotReadableError'
            ? 'La cámara está ocupada o no se puede iniciar. Utiliza el lector externo o el código manual.'
            : 'Cámara no disponible. Utiliza el lector externo o el código manual.',
      );
    },
  );
  useEffect(() => {
    scanner.start();
  }, []);
  const close = () => {
    scanner.stop();
    onClose();
  };
  const manual = () => {
    scanner.stop();
    onManual();
  };
  return (
    <Modal
      title="Escanear código QR"
      description="Identifica la solicitud. La validación se completa en su detalle."
      onClose={close}
      trapFocus
      respectReducedMotion
      className="handoff-camera-dialog"
      footer={
        <div className="flex flex-wrap justify-between gap-2">
          <button type="button" className={btnSecondarySm} onClick={manual}>
            Ingresar código manualmente
          </button>
          <button type="button" className={btnSecondary} onClick={close}>
            Cancelar
          </button>
        </div>
      }
    >
      <div className="p-5 sm:p-6">
        <div className="handoff-camera-viewport">
          <video
            ref={scanner.videoRef}
            muted
            playsInline
            aria-label="Visor de cámara para escanear QR"
            className={scanner.active ? '' : 'invisible'}
          />
          {scanner.active ? (
            <div className="handoff-scan-guide" aria-hidden="true" />
          ) : (
            <ScanLine
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 size-12 -translate-x-1/2 -translate-y-1/2 text-slate-400"
            />
          )}
        </div>
        {error ? (
          <div role="alert" className="mt-4 space-y-3 text-sm text-rose-700">
            <p>{error}</p>
            <button
              type="button"
              className={btnSecondarySm}
              onClick={() => {
                setError('');
                scanner.start();
              }}
            >
              Reintentar cámara
            </button>
          </div>
        ) : (
          <div role="status" className="mt-4 text-sm text-subtle">
            {detected
              ? 'Código detectado. Abriendo el contexto de la solicitud…'
              : scanner.stage === 'active'
                ? 'Coloca el QR dentro del recuadro. Esperando lectura del código…'
                : 'Iniciando cámara… Permite el acceso si el navegador lo solicita.'}
          </div>
        )}
      </div>
    </Modal>
  );
}
