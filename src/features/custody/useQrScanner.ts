import { useEffect, useRef, useState } from 'react';

/** ZXing compartido por el mostrador y el detalle; una lectura por sesión, con cierre explícito. */
export function useQrScanner(
  onResult: (text: string) => void,
  onError: (reason?: unknown) => void,
) {
  const [active, setActive] = useState(false);
  const [stage, setStage] = useState<'idle' | 'starting' | 'active'>('idle');
  const videoRef = useRef<HTMLVideoElement>(null);
  const handlers = useRef({ onResult, onError });
  handlers.current = { onResult, onError };
  const dispose = useRef<() => void>(() => {});
  const stop = () => {
    dispose.current();
    setActive(false);
    setStage('idle');
  };
  const start = () => {
    setStage('starting');
    setActive(true);
  };
  useEffect(() => {
    if (!active || !videoRef.current) return;
    const video = videoRef.current;
    let cancelled = false,
      delivered = false;
    let controls: { stop(): void } | undefined;
    let stream: MediaStream | undefined;
    const release = () => {
      controls?.stop();
      stream?.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    };
    dispose.current = () => {
      cancelled = true;
      release();
    };
    void import('@zxing/browser')
      .then(async ({ BrowserQRCodeReader }) => {
        if (cancelled) return;
        // Mismas restricciones que decodeFromVideoDevice(undefined): cámara trasera.
        if (!navigator.mediaDevices?.getUserMedia)
          throw new Error('Camera unavailable');
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          release();
          return;
        }
        controls = await new BrowserQRCodeReader().decodeFromStream(
          stream,
          video,
          (result) => {
            if (!result || cancelled || delivered) return;
            delivered = true;
            release();
            setActive(false);
            setStage('idle');
            handlers.current.onResult(result.getText());
          },
        );
        if (cancelled || delivered) release();
        else setStage('active');
      })
      .catch((reason) => {
        release();
        if (cancelled || delivered) return;
        setActive(false);
        setStage('idle');
        handlers.current.onError(reason);
      });
    return () => {
      cancelled = true;
      release();
      dispose.current = () => {};
    };
  }, [active]);
  return {
    active,
    stage,
    start,
    stop,
    toggle: () => (active ? stop() : start()),
    videoRef,
  };
}
