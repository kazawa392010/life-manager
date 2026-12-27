import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export function Modal({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-[rgb(var(--color-shadow))]/60 p-0 backdrop-blur-sm md:items-center md:p-4" role="presentation">
      <div
        className={`modal-panel card relative w-full overflow-y-auto overscroll-y-contain rounded-t-2xl rounded-b-none !bg-surface p-4 shadow-card-lg animate-pop md:max-h-[90vh] md:rounded-xl2 md:p-6 ${
          wide ? 'max-w-2xl' : 'max-w-md'
        }`}
      >
        <span
          className="absolute inset-x-5 top-0 h-[3px] rounded-full opacity-80 md:inset-x-6"
          style={{ backgroundImage: 'linear-gradient(90deg, rgb(var(--color-accent)), rgb(var(--color-accent-2)))' }}
        />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="page-title text-lg">{title}</h2>
          <button onClick={onClose} className="btn-ghost !p-1.5" aria-label="Đóng">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
