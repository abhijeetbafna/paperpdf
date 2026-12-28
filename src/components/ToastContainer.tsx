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
    icon: <Info className="w-4 h-4 text-[#6a5fc1] dark:text-[#c2ef4e] shrink-0" />,
    border: 'border-[#6a5fc1]/30',
    badge: 'bg-[#6a5fc1]/10',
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
            className={`pointer-events-auto animate-slide-up flex items-center gap-2.5 px-3.5 py-2.5 rounded-[12px] bg-[var(--surface-panel)]/95 backdrop-blur-md border ${style.border} shadow-xl text-xs font-medium text-[var(--text-primary)]`}
          >
            <div className={`p-1 rounded-[8px] ${style.badge}`}>{style.icon}</div>
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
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
