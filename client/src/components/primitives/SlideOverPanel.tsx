import React, { useEffect, useId } from 'react';

export interface SlideOverPanelProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  badgeText?: string;
  side?: 'right' | 'left';
  width?: 'md' | 'lg' | 'xl';
  children: React.ReactNode;
  headerActions?: React.ReactNode;
  testId?: string;
}

/**
 * Standardized cartoon-game slide-over panel primitive shared between the 2D dashboard
 * and 3D office workstation/creature inspection overlays.
 */
export function SlideOverPanel({
  isOpen,
  onClose,
  title,
  subtitle,
  badgeText,
  side = 'right',
  width = 'lg',
  children,
  headerActions,
  testId = 'slide-over-panel'
}: SlideOverPanelProps): React.ReactElement | null {
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => {
      window.removeEventListener('keydown', onWindowKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="slide-over-backdrop"
      data-testid={`${testId}-backdrop`}
      onClick={onClose}
      onKeyDown={(e) => {
        // Keep world/global hotkeys out, but let Escape close the panel. Inside the terminal,
        // Escape is a real CLI key, so it stays isolated there (use the close button instead).
        const inTerminal = (e.target as HTMLElement).closest?.('.terminal-panel');
        if (e.key === 'Escape' && !inTerminal) return;
        e.stopPropagation();
      }}
      onKeyUp={(e) => e.stopPropagation()}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`slide-over-drawer slide-over-${side} slide-over-${width}`}
        data-testid={testId}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="slide-over-header">
          <div className="slide-over-header-titles">
            {badgeText && <span className="game-pill game-pill-accent">{badgeText}</span>}
            <h2 id={titleId} className="slide-over-title">
              {title}
            </h2>
            {subtitle && <p className="slide-over-subtitle">{subtitle}</p>}
          </div>
          <div className="slide-over-header-actions">
            {headerActions}
            <button
              type="button"
              className="game-btn game-btn-ghost"
              onClick={onClose}
              aria-label="Close panel"
              data-testid={`${testId}-close`}
            >
              ✕ Esc
            </button>
          </div>
        </header>
        <div className="slide-over-content">{children}</div>
      </aside>
    </div>
  );
}

