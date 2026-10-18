import React from 'react';
import type { GameNotification } from './notificationStore.js';

export interface NotificationCenterProps {
  notifications: readonly GameNotification[];
  onDismiss: (id: string) => void;
  onClearAll: () => void;
}

export function NotificationCenter({
  notifications,
  onDismiss,
  onClearAll
}: NotificationCenterProps): React.ReactElement | null {
  if (notifications.length === 0) {
    return null;
  }

  return (
    <section
      className="notification-tray"
      aria-label="Office notifications"
      data-testid="notification-tray"
    >
      <div className="notification-tray-header">
        <span className="notification-tray-title">
          🔔 Office Alerts ({notifications.length})
        </span>
        {notifications.length > 1 && (
          <button
            type="button"
            className="game-btn game-btn-xs game-btn-ghost"
            onClick={onClearAll}
            data-testid="notifications-clear-all"
          >
            Clear All
          </button>
        )}
      </div>
      <div className="notification-list">
        {notifications.slice(0, 4).map((item) => (
          <article
            key={item.id}
            className={`notification-card notification-${item.type}`}
            data-testid={`notification-item-${item.id}`}
          >
            <div className="notification-card-main">
              <div className="notification-card-top">
                <strong className="notification-card-title">{item.title}</strong>
                {item.occurrences > 1 && (
                  <span
                    className="game-pill game-pill-counter"
                    data-testid={`notification-count-${item.id}`}
                  >
                    ×{item.occurrences}
                  </span>
                )}
              </div>
              <p className="notification-card-message">{item.message}</p>
            </div>
            <div className="notification-card-actions">
              {item.action && (
                <button
                  type="button"
                  className="game-btn game-btn-xs game-btn-primary"
                  onClick={() => {
                    item.action?.onClick();
                    onDismiss(item.id);
                  }}
                  data-testid={`notification-action-${item.id}`}
                >
                  {item.action.label}
                </button>
              )}
              <button
                type="button"
                className="game-btn game-btn-xs game-btn-ghost"
                onClick={() => onDismiss(item.id)}
                aria-label={`Dismiss ${item.title}`}
                data-testid={`notification-dismiss-${item.id}`}
              >
                ✕
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

