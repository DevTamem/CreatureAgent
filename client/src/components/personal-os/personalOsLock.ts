export type LockAvatarId = 'capybara' | 'cat' | 'fox' | 'owl' | 'penguin' | 'panda';

export interface LockAvatarSpec {
  readonly id: LockAvatarId;
  readonly label: string;
  readonly emoji: string;
  readonly bgStart: string;
  readonly bgEnd: string;
  readonly ringColor: string;
}

export const LOCK_AVATAR_PRESETS: readonly LockAvatarSpec[] = [
  {
    id: 'capybara',
    label: 'Capybara',
    emoji: '🦫',
    bgStart: '#f59e0b',
    bgEnd: '#92400e',
    ringColor: '#fde68a'
  },
  {
    id: 'cat',
    label: 'Office Cat',
    emoji: '🐱',
    bgStart: '#fb7185',
    bgEnd: '#9f1239',
    ringColor: '#fecdd3'
  },
  {
    id: 'fox',
    label: 'Red Fox',
    emoji: '🦊',
    bgStart: '#fb923c',
    bgEnd: '#c2410c',
    ringColor: '#fed7aa'
  },
  {
    id: 'owl',
    label: 'Night Owl',
    emoji: '🦉',
    bgStart: '#818cf8',
    bgEnd: '#3730a3',
    ringColor: '#c7d2fe'
  },
  {
    id: 'penguin',
    label: 'Penguin',
    emoji: '🐧',
    bgStart: '#38bdf8',
    bgEnd: '#0369a1',
    ringColor: '#bae6fd'
  },
  {
    id: 'panda',
    label: 'Panda',
    emoji: '🐼',
    bgStart: '#34d399',
    bgEnd: '#065f46',
    ringColor: '#a7f3d0'
  }
] as const;

export const PERSONAL_OS_PIN_STORAGE_KEY = 'creature-office:personal-os-pin';
export const PERSONAL_OS_AVATAR_STORAGE_KEY = 'creature-office:personal-os-avatar';
export const PERSONAL_OS_PIN_LENGTH = 4;

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function getLockAvatarSpec(id: LockAvatarId): LockAvatarSpec {
  return LOCK_AVATAR_PRESETS.find((a) => a.id === id) ?? LOCK_AVATAR_PRESETS[0]!;
}

export function loadSavedPin(): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(PERSONAL_OS_PIN_STORAGE_KEY);
    return raw && isValidPin(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function savePin(pin: string): void {
  if (!isValidPin(pin)) return;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(PERSONAL_OS_PIN_STORAGE_KEY, pin);
    }
  } catch {
    /* ignore storage quota / privacy mode errors */
  }
}

export function loadSavedAvatarId(): LockAvatarId {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'capybara';
    const raw = window.localStorage.getItem(PERSONAL_OS_AVATAR_STORAGE_KEY);
    if (raw && LOCK_AVATAR_PRESETS.some((a) => a.id === raw)) {
      return raw as LockAvatarId;
    }
  } catch {
    /* ignore */
  }
  return 'capybara';
}

export function saveAvatarId(id: LockAvatarId): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(PERSONAL_OS_AVATAR_STORAGE_KEY, id);
    }
  } catch {
    /* ignore */
  }
}
