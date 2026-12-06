'use client';

import { useRef, type ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  onClose?: () => void;
  /**
   * Varsayılan olarak `false`: form/veri girişi içeren popup'larda dışarı yanlışlıkla tıklama,
   * metin seçerken sürükleyip dışarıda bırakma veya tarayıcı otomatik doldurma/select açılır menüsü
   * sırasında popup'ın kapanmasını tamamen engeller.
   */
  closeOnBackdrop?: boolean;
  disabled?: boolean;
  backdropClassName?: string;
  panelClassName?: string;
  children: ReactNode;
}

export function Modal({
  open,
  onClose,
  closeOnBackdrop = false,
  disabled = false,
  backdropClassName = '',
  panelClassName = '',
  children,
}: ModalProps) {
  const pointerDownOnBackdrop = useRef(false);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onPointerDown={(e) => {
        pointerDownOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (
          closeOnBackdrop &&
          !disabled &&
          onClose &&
          e.target === e.currentTarget &&
          pointerDownOnBackdrop.current
        ) {
          onClose();
        }
        pointerDownOnBackdrop.current = false;
      }}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/55 p-3 sm:p-4 backdrop-blur-[2px] ${backdropClassName}`}
    >
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className={panelClassName}
      >
        {children}
      </div>
    </div>
  );
}
