import { AnimatePresence, motion } from 'motion/react';
import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { requestGuardedNavigation } from '../../shared/navigation/pendingNavigation';

export function SidebarUserCard({
  compact,
  onNavigate,
}: {
  compact: boolean;
  onNavigate: () => void;
}) {
  const { currentUser, logout } = useApp();
  const navigate = useNavigate();
  const initials = currentUser.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();
  const role = currentUser.role === 'ADMIN' ? 'Administrador' : 'Supervisor';
  return (
    <div
      className={`relative z-10 h-24 border-t border-sky-200/15 bg-gradient-to-t from-black/20 to-transparent ${compact ? 'flex flex-col items-center justify-center gap-1 px-2 py-2' : 'grid grid-cols-[36px_minmax(0,1fr)_32px] items-center gap-x-2.5 gap-y-1 px-3 py-3'}`}
    >
      <span
        role="img"
        title={`${currentUser.name} · ${role} · ${currentUser.email}`}
        aria-label={`${currentUser.name}, ${role}, ${currentUser.email}`}
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-50 to-sky-200 text-xs font-bold text-primary ring-2 ring-brand-lime/80 shadow-[0_0_16px_-2px_rgba(143,207,106,0.6)]"
      >
        {initials}
      </span>
      <AnimatePresence initial={false}>
        {!compact && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="min-w-0 flex-1"
          >
            <p
              className="truncate text-xs font-semibold text-white"
              title={currentUser.name}
            >
              {currentUser.name}
            </p>
            <p
              className="mt-1 break-all text-[11px] leading-4 text-sky-100/85"
              title={currentUser.email}
            >
              {currentUser.email}
            </p>
            <span className="mt-1 inline-flex capsule-dark rounded-full border border-sky-200/25 bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-sky-50">
              {role}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
      <motion.button
        type="button"
        title="Cerrar sesión"
        aria-label="Cerrar sesión"
        whileTap={{ scale: 0.94 }}
        onClick={() =>
          requestGuardedNavigation(() => {
            logout();
            onNavigate();
            navigate('/login');
          })
        }
        className={`sidebar-focus flex shrink-0 cursor-pointer items-center justify-center rounded-xl text-sky-100 transition-colors hover:bg-white/10 hover:text-white ${compact ? 'size-10' : 'size-8'}`}
      >
        <LogOut className="size-4" aria-hidden="true" />
      </motion.button>
    </div>
  );
}
