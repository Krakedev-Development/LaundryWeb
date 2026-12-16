import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import whiteLogo from '../../../assets/logo-laundry-white.png';
import { Lock, Mail, ArrowRight, Sparkles, Leaf } from 'lucide-react';
import { session, useSessionStatus } from '../../services/auth/session';
import { btnPrimary, field } from '../../shared/ui/controls';
import { WASHER_TIMING, useWasherPhase, washerTransition } from './washer/washerStore';
import { WasherStage } from './washer/WasherStage';

// Misma regla que la API: 10 a 72 caracteres con letras y números.
const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{10,72}$/;

// Recorrido de una solicitud, solo decorativo: cada cápsula es un tramo de la operación.
const FLOW_STEPS = [
  { label: 'Recogida', style: 'from-sky-950 to-sky-900 text-sky-100 w-[68%]' },
  { label: 'Planta', style: 'from-primary-bright to-primary text-white w-[78%]' },
  { label: 'Despacho', style: 'from-sky-300 to-sky-400 text-ink w-[88%]' },
  { label: 'Entrega', style: 'from-lime-300 to-brand-lime text-lime-950 w-full' },
];

const submitClass = `${btnPrimary} mt-4 w-full !py-3 text-xs sm:text-sm`;

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const status = useSessionStatus();
  const washerPhase = useWasherPhase();
  const sunk = washerPhase === 'entering' || washerPhase === 'washing';
  // Retiro de la lavadora de entrada: solo si el rechazo llegó antes de que el overlay cubriera.
  const retiring =
    (washerPhase === 'rejecting' || washerPhase === 'cancelling') && !washerTransition.hasCovered();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Con la lavadora en marcha, el dashboard no se monta hasta que la tarjeta terminó de entrar.
  useEffect(() => {
    if (status === 'signed-in' && washerPhase !== 'entering')
      navigate('/dashboard', { replace: true });
  }, [status, washerPhase, navigate]);

  const run = async (action: () => Promise<void>) => {
    setError('');
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo iniciar sesión.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    // La lavadora cubre la espera: arranca al enviar, sin esperar la respuesta de la API.
    const animated = washerTransition.start();
    void run(async () => {
      try {
        await session.login(email.trim(), password);
      } catch (err) {
        if (animated) washerTransition.reject();
        throw err;
      }
      if (!animated) return;
      // Con contraseña temporal el acceso sigue en este formulario, no en el dashboard.
      if (session.getStatus() === 'signed-in') washerTransition.succeed();
      else washerTransition.cancel();
    });
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!PASSWORD_RULE.test(newPassword))
      return setError(
        'La nueva contraseña debe tener entre 10 y 72 caracteres, con letras y números.',
      );
    if (newPassword !== confirmPassword)
      return setError('Las contraseñas no coinciden.');
    void run(() => session.changePassword(password, newPassword));
  };

  const changing = status === 'password-change-required';

  return (
    <div className="surface-deep grain relative flex min-h-screen w-full items-center justify-center overflow-hidden p-4 sm:p-8">
      {/* Aurora: luces grandes y lentas que dan profundidad al fondo. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="aurora-blob animate-aurora-a -left-24 -top-32 size-[34rem] bg-sky-600/45" />
        <div className="aurora-blob animate-aurora-b -bottom-40 right-[-6rem] size-[36rem] bg-brand-lime/25" />
        <div className="aurora-blob animate-aurora-c left-1/3 top-1/4 size-[26rem] bg-sky-400/25" />
        {/* Malla fina que se desvanece hacia los bordes. */}
        <div
          className="absolute inset-0 opacity-[0.18]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(185,222,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(185,222,255,0.5) 1px, transparent 1px)',
            backgroundSize: '56px 56px',
            maskImage: 'radial-gradient(ellipse at center, #000 20%, transparent 72%)',
            WebkitMaskImage: 'radial-gradient(ellipse at center, #000 20%, transparent 72%)',
          }}
        />
      </div>

      {/* Lavadora de entrada: detrás de la tarjeta, que se encoge hacia su puerta. */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center"
        initial={{ opacity: 0, scale: 0.6 }}
        animate={
          washerPhase === 'entering'
            ? { opacity: [0, 0, 1, 1, 1, 1], scale: [0.6, 0.6, 1, 1, 1.07, 1] }
            : washerPhase === 'washing'
              ? { opacity: 1, scale: 1 }
              : { opacity: 0, scale: retiring ? 0.9 : 0.6 }
        }
        transition={
          washerPhase === 'entering'
            ? { duration: WASHER_TIMING.enter / 1000, times: [0, 0.3, 0.5, 0.72, 0.88, 1], ease: 'easeOut' }
            : { duration: washerPhase === 'washing' ? 0 : 0.4, ease: 'easeOut' }
        }
      >
        <WasherStage
          state={washerPhase === 'rejecting' ? 'rejected' : sunk ? 'washing' : 'idle'}
          caption=""
          captionLive={false}
        />
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 22, scale: 0.97 }}
        // Al enviar el login, la tarjeta se encoge en espiral y entra por la puerta de la lavadora
        // (que está detrás, a su misma escala de pantalla). Se mantiene opaca hasta casi el final
        // para verse entrar, no apagarse. Si el acceso falla, vuelve a su sitio.
        animate={
          sunk
            ? {
                opacity: [1, 1, 0],
                scale: [1, 0.3, 0.04],
                rotate: [0, 60, 140],
                y: [0, -6, -14],
              }
            : { opacity: 1, y: 0, scale: 1, rotate: 0 }
        }
        transition={
          sunk
            ? {
                duration: WASHER_TIMING.enter / 1000,
                // Cae rápido a un tercio y se zambulle en la puerta (acelera hacia el final).
                times: [0, 0.5, 1],
                ease: ['easeOut', 'easeIn'],
                opacity: {
                  duration: WASHER_TIMING.enter / 1000,
                  times: [0, 0.86, 1],
                  ease: 'linear',
                },
              }
            : { duration: 0.6, ease: [0.22, 1, 0.36, 1] }
        }
        className="glow-border relative z-10 flex w-full max-w-4xl flex-col overflow-hidden rounded-3xl shadow-[0_40px_100px_-20px_rgba(0,8,28,0.75)] md:flex-row"
      >
        {/* Panel de marca: vidrio oscuro con el recorrido de la operación. */}
        <div className="glass-dark relative flex flex-col justify-between rounded-none border-0 border-b border-sky-200/15 p-8 sm:p-10 md:w-[46%] md:border-b-0 md:border-r">
          <div>
            <img
              src={whiteLogo}
              alt="CFL LAUNDRY CLEAN FRESH"
              className="block h-auto w-48 object-contain"
            />

            <div className="mt-8">
              <span className="capsule-dark inline-flex items-center gap-1.5 rounded-full border border-sky-200/25 bg-white/10 px-3 py-1 text-[11px] font-bold text-sky-50">
                <Sparkles className="size-3.5 text-brand-lime" aria-hidden="true" />
                Centro de Operaciones Digital
              </span>

              <h1 className="mt-4 text-2xl font-extrabold leading-snug tracking-tight text-white sm:text-3xl">
                La operación de tu lavandería,{' '}
                <span className="text-gradient-lime">en un solo lugar.</span>
              </h1>

              <p className="mt-3 text-xs leading-relaxed text-sky-100/85 sm:text-sm">
                Control integral para recogida a domicilio, procesamiento en
                planta de lavado, despacho dinámico de choferes y entregas
                puntuales.
              </p>
            </div>

            <ol
              aria-hidden="true"
              className="mt-7 flex flex-col items-start gap-2"
            >
              {FLOW_STEPS.map((step, index) => (
                <li
                  key={step.label}
                  className={`rise-in capsule-dark rounded-full bg-gradient-to-r px-4 py-1.5 text-[11px] font-bold tracking-wide ${step.style}`}
                  style={{ animationDelay: `${0.35 + index * 0.12}s` }}
                >
                  {step.label}
                </li>
              ))}
            </ol>
          </div>

          <div className="mt-8 border-t border-sky-200/15 pt-6">
            <div className="flex items-center gap-3">
              <Leaf
                className="animate-float size-6 shrink-0 text-brand-lime drop-shadow-[0_0_10px_rgba(143,207,106,0.8)]"
                aria-hidden="true"
              />
              <div>
                <p className="text-xs font-bold text-white">
                  Tu ropa siempre limpia, fresca y natural.
                </p>
                <p className="text-[11px] text-sky-100/75">
                  Operaciones eficientes para un mejor mañana.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Formulario: superficie clara para escribir con comodidad. */}
        <div className="relative flex flex-1 flex-col justify-center overflow-hidden bg-white p-8 sm:p-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-sky-200/50 blur-3xl"
          />
          <div className="relative mb-6">
            <h2 className="text-xl font-extrabold tracking-tight text-ink">
              {changing ? 'Define tu contraseña' : 'Acceso a la plataforma'}
            </h2>
            <p className="mt-1 text-xs text-subtle">
              {changing
                ? 'Tu cuenta usa una contraseña temporal. Crea una nueva para continuar.'
                : 'Ingresa tus credenciales internas de operador.'}
            </p>
          </div>

          {error && (
            <motion.p
              role="alert"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="relative mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              {error}
            </motion.p>
          )}

          {!changing ? (
            <form onSubmit={handleLogin} className="relative space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Correo corporativo
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={`${field} mt-0 pl-10 text-xs sm:text-sm`}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${field} mt-0 pl-10 font-mono text-xs sm:text-sm`}
                  />
                </div>
              </div>

              <motion.button
                type="submit"
                whileTap={{ scale: 0.98 }}
                disabled={busy || status === 'checking'}
                className={submitClass}
              >
                <span>{busy ? 'Ingresando…' : 'Iniciar sesión'}</span>
                <ArrowRight className="h-4 w-4" />
              </motion.button>
            </form>
          ) : (
            <form onSubmit={handleChangePassword} className="relative space-y-4">
              <div>
                <label
                  htmlFor="new-password"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Nueva contraseña
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="new-password"
                    type="password"
                    required
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className={`${field} mt-0 pl-10 font-mono text-xs sm:text-sm`}
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="confirm-password"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Confirma la contraseña
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="confirm-password"
                    type="password"
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={`${field} mt-0 pl-10 font-mono text-xs sm:text-sm`}
                  />
                </div>
              </div>
              <motion.button
                type="submit"
                whileTap={{ scale: 0.98 }}
                disabled={busy}
                className={submitClass}
              >
                <span>{busy ? 'Guardando…' : 'Guardar y continuar'}</span>
                <ArrowRight className="h-4 w-4" />
              </motion.button>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
};
