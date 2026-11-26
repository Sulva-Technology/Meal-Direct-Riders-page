import type { ReactNode } from 'react';
import { motion } from 'motion/react';

interface AuthLayoutProps {
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidthClass?: string;
}

/** Shared branded glassmorphism layout for authentication pages. */
export function AuthLayout({
  subtitle,
  children,
  footer,
  maxWidthClass = 'max-w-md',
}: AuthLayoutProps) {
  return (
    <div className="h-screen w-full overflow-y-auto custom-scrollbar relative bg-gradient-to-br from-green-50 to-slate-100">
      {/* Ambient background accents */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <motion.div
          animate={{ y: [0, -20, 0], rotate: [0, 5, 0] }}
          transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-16 left-[8%] w-64 h-64 bg-primary-200/40 rounded-full blur-3xl"
        />
        <motion.div
          animate={{ y: [0, 30, 0], scale: [1, 1.1, 1] }}
          transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute bottom-16 right-[8%] w-96 h-96 bg-primary-500/20 rounded-full blur-3xl"
        />
      </div>

      <div className="min-h-full w-full flex items-center justify-center px-4 py-8 sm:py-12 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          className={`glass-panel w-full ${maxWidthClass} p-6 sm:p-8 rounded-3xl shadow-2xl shadow-green-900/5 relative overflow-hidden`}
        >
          <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-primary-600 via-primary-500 to-primary-200" />

          <div className="text-center mb-7 sm:mb-8 mt-1">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.1, type: 'spring', stiffness: 220, damping: 20 }}
              className="w-16 h-16 sm:w-20 sm:h-20 mx-auto shrink-0 mb-4 sm:mb-5"
            >
              <img
                src="/logo.png"
                alt="Meal Direct"
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-[20px] sm:rounded-[24px] shadow-xl shadow-[#10B981]/30 object-cover"
              />
            </motion.div>
            <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#0f172a] mb-1.5">
              <span className="text-[#0f172a]">Meal </span>
              <span className="text-[#10B981]">Direct</span>
            </h1>
            <p className="text-sm sm:text-base text-slate-500 font-medium">{subtitle}</p>
          </div>

          {children}

          {footer && <div className="mt-7 text-center text-sm text-slate-500">{footer}</div>}
        </motion.div>
      </div>
    </div>
  );
}
