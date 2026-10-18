export type NotificationType = 'info' | 'success' | 'warning' | 'error';

export interface NotificationAction {
  label: string;
  onClick: () => void;
}

export interface GameNotification {
  id: string;
  dedupeKey: string;
  type: NotificationType;
  title: string;
  message: string;
  timestamp: string;
  occurrences: number;
  action?: NotificationAction;
}

export interface AddNotificationInput {
  id?: string;
  dedupeKey?: string;
  type: NotificationType;
  title: string;
  message: string;
  timestamp?: string;
  action?: NotificationAction;
}

/**
 * Pure deduplicating reducer for notifications (P09.5).
 * Identical active notifications (matching dedupeKey or type+title+message)
 * are coalesced and incremented rather than duplicated.
 */
export function upsertDeduplicatedNotification(
  existing: readonly GameNotification[],
  incoming: AddNotificationInput,
  maxItems = 25
): GameNotification[] {
  const dedupeKey =
    incoming.dedupeKey ??
    `${incoming.type}:${incoming.title.trim().toLowerCase()}:${incoming.message.trim().toLowerCase()}`;
  const now = incoming.timestamp ?? new Date().toISOString();

  const existingIndex = existing.findIndex((item) => item.dedupeKey === dedupeKey);
  if (existingIndex !== -1) {
    const target = existing[existingIndex];
    const updated: GameNotification = {
      ...target,
      title: incoming.title,
      message: incoming.message,
      timestamp: now,
      occurrences: target.occurrences + 1,
      action: incoming.action ?? target.action
    };
    const next = [...existing];
    next.splice(existingIndex, 1);
    return [updated, ...next].slice(0, maxItems);
  }

  const created: GameNotification = {
    id: incoming.id ?? `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    dedupeKey,
    type: incoming.type,
    title: incoming.title,
    message: incoming.message,
    timestamp: now,
    occurrences: 1,
    action: incoming.action
  };

  return [created, ...existing].slice(0, maxItems);
}

