'use client';

import React, { useEffect } from 'react';
import { UI_CLASSES } from '@/config/limits';

interface ModalProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
  size?: 'default' | 'wide';
  hideTitle?: boolean;
}

export function Modal({
  title,
  onClose,
  children,
  className = '',
  size = 'default',
  hideTitle = false,
}: ModalProps) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-[#141414]/50 p-4 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`${UI_CLASSES.card} w-full ${
          size === 'wide'
            ? 'max-h-[calc(100dvh-2rem)] max-w-[920px] overflow-y-auto !bg-[#FFFCF8] !backdrop-blur-none p-0'
            : 'max-w-md p-6'
        } ${className}`}
      >
        {!hideTitle && <h2 className="mb-3 font-serif text-3xl">{title}</h2>}
        {children}
      </div>
    </div>
  );
}
