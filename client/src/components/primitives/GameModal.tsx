import React, { useEffect, useId, useRef } from 'react';

export interface GameModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  badgeText?: string;
  size?: 'sm' | 'md' | 'lg';
  children: React.ReactNode;
  footer?: React.ReactNode;
  testId?: string;
}

/**
 * Reusable cartoon-game modal primitive used in both the 2D dashboard and 3D office HUD overlays.
 * Uses native `<dialog closedby="any">` + `showModal()` with a coordinate-checked light-dismiss
 * fallback for browsers/environments without `HTMLDialogElement.prototype.closedBy`.
 */
export function GameModal({
  isOpen,
  onClose,
  title,
  subtitle,
  badgeText,
  size = 'md',
  children,
  footer,
  testId = 'game-modal'
}: GameModalProps): React.ReactElement | null {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (typeof dialog.showModal === 'function') {
        if (!dialog.open) {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute('open', '');
          }
        }
      } else {
        dialog.setAttribute('open', '');
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !isOpen) return;

    const handleClose = () => {
      onClose();
    };

    const handleCancel = (e: Event) => {
      e.preventDefault();
      onClose();
    };

    // Fallback for browsers without native `<dialog closedby="any">` support
    const handleBackdropClick = (event: MouseEvent) => {
      if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) {
        return;
      }
      if (event.target !== dialog) return;

      const rect = dialog.getBoundingClientRect();
      // In headless test environments where rect dimensions are all 0, treat direct dialog click as backdrop click
      if (rect.width === 0 && rect.height === 0) {
        onClose();
        return;
      }

      const isDialogContent =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;

      if (isDialogContent) return;
      onClose();
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('click', handleBackdropClick);

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('click', handleBackdropClick);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDialogElement>) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      aria-modal="true"
      className={`game-modal game-modal-${size}`}
      data-testid={testId}
      onKeyDown={handleKeyDown}
      onKeyUp={(e) => e.stopPropagation()}
    >
      <div className="game-modal-surface" onClick={(e) => e.stopPropagation()}>
        <header className="game-modal-header">
          <div>
            {badgeText && <span className="game-pill game-pill-accent">{badgeText}</span>}
            <h2 id={titleId} className="game-modal-title">
              {title}
            </h2>
            {subtitle && <p className="game-modal-subtitle">{subtitle}</p>}
          </div>
          <button
            type="button"
            className="game-btn game-btn-ghost game-modal-close"
            onClick={onClose}
            aria-label="Close modal"
            data-testid={`${testId}-close`}
          >
            ✕
          </button>
        </header>
        <div className="game-modal-body">{children}</div>
        {footer && <footer className="game-modal-footer">{footer}</footer>}
      </div>
    </dialog>
  );
}
