'use client';

import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertTriangle, Check, Lightbulb } from 'lucide-react';

export type ToastKind = 'ok' | 'err' | 'info';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastItem {
  id: string;
  kind: ToastKind;
  message: string;
  action?: ToastAction;
}

interface ToastContextValue {
  showToast: (kind: ToastKind, message: string, action?: ToastAction) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_STYLE: Record<ToastKind, { bg: string; Icon: typeof Check }> = {
  ok: { bg: 'bg-green-600', Icon: Check },
  err: { bg: 'bg-red-600', Icon: AlertTriangle },
  info: { bg: 'bg-[#2B2A27]', Icon: Lightbulb },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (kind: ToastKind, message: string, action?: ToastAction) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, kind, message, action }]);
      setTimeout(() => dismiss(id), action ? 6000 : 3200);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-20 z-[80] flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((toast) => {
          const { bg, Icon } = TOAST_STYLE[toast.kind];
          return (
            <div
              key={toast.id}
              className={`pointer-events-auto flex min-h-[44px] items-center gap-2 rounded-full px-4 font-semibold text-white shadow-lg ${bg}`}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{toast.message}</span>
              {toast.action && (
                <button
                  type="button"
                  onClick={() => {
                    dismiss(toast.id);
                    toast.action?.onClick();
                  }}
                  className="ml-1 min-h-[44px] cursor-pointer px-2 underline"
                >
                  {toast.action.label}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast harus dipakai di dalam ToastProvider.');
  }
  return ctx;
}
