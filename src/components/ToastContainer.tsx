import React from 'react';
import { useToastStore, type ToastVariant } from '../store/toastStore';
import {
  CheckCircle as CheckCircle2,
  Info,
  Warning as AlertTriangle,
  XCircle,
  X,
} from '@phosphor-icons/react';

const VARIANT_STYLES: Record<
  ToastVariant,
  { icon: React.ReactNode; border: string; badge: string }
> = {
  success: {
    icon: <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />,
    border: 'border-emerald-500/30',
    badge: 'bg-emerald-500/10',
  },
  info: {
    icon: <Info className="w-4 h-4 text-blue-500 shrink-0" />,
    border: 'border-blue-500/30',
    badge: 'bg-blue-500/10',
  },
  warning: {
    icon: <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />,
    border: 'border-amber-500/30',
    badge: 'bg-amber-500/10',
  },
  error: {
    icon: <XCircle className="w-4 h-4 text-rose-500 shrink-0" />,
    border: 'border-rose-500/30',
    badge: 'bg-rose-500/10',
  },
};

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none"
    >
      {toasts.map((toast) => {
        const style = VARIANT_STYLES[toast.variant];
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto animate-slide-up flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border ${style.border} shadow-xl text-xs font-medium text-zinc-800 dark:text-zinc-100`}
          >
            <div className={`p-1 rounded-lg ${style.badge}`}>{style.icon}</div>
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
