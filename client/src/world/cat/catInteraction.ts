/**
 * Tiny external store bridging the in-scene cat controller and the HUD / global `E` key handler
 * in `OfficeWorld`, so petting never conflicts with other interactables.
 */
export interface CatInteractionSnapshot {
  /** `[E] Pet Cat` should be shown (cat is SITTING within petting range). */
  canPet: boolean;
  /** Cat is asleep and the player is close. */
  nearSleepingCat: boolean;
  /** Transient "Shh... the cat is sleeping" notice visible. */
  sleepingNotice: boolean;
}

type Listener = () => void;

export const SLEEPING_NOTICE_TEXT = 'Shh... the cat is sleeping';
const NOTICE_DURATION_MS = 1600;

export class CatInteractionStore {
  private snapshot: CatInteractionSnapshot = {
    canPet: false,
    nearSleepingCat: false,
    sleepingNotice: false
  };
  private listeners = new Set<Listener>();
  private petRequested = false;
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;

  getSnapshot = (): CatInteractionSnapshot => this.snapshot;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private update(patch: Partial<CatInteractionSnapshot>): void {
    const next = { ...this.snapshot, ...patch };
    if (
      next.canPet === this.snapshot.canPet &&
      next.nearSleepingCat === this.snapshot.nearSleepingCat &&
      next.sleepingNotice === this.snapshot.sleepingNotice
    ) {
      return;
    }
    this.snapshot = next;
    for (const l of [...this.listeners]) l();
  }

  /** Called by the cat controller each frame; only notifies on change. */
  setStatus(canPet: boolean, nearSleepingCat: boolean): void {
    this.update({ canPet, nearSleepingCat, ...(nearSleepingCat ? {} : { sleepingNotice: false }) });
  }

  /** Returns true (and queues a pet) only when the cat is currently pettable. */
  requestPet(): boolean {
    if (!this.snapshot.canPet) return false;
    this.petRequested = true;
    return true;
  }

  consumePetRequest(): boolean {
    const requested = this.petRequested;
    this.petRequested = false;
    return requested;
  }

  /** `E` near a sleeping cat: show a quiet notice without waking it. */
  pokeSleepingCat(): boolean {
    if (!this.snapshot.nearSleepingCat) return false;
    this.update({ sleepingNotice: true });
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => {
      this.noticeTimer = null;
      this.update({ sleepingNotice: false });
    }, NOTICE_DURATION_MS);
    return true;
  }

  reset(): void {
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
    this.noticeTimer = null;
    this.petRequested = false;
    this.update({ canPet: false, nearSleepingCat: false, sleepingNotice: false });
  }
}

export const catInteractionStore = new CatInteractionStore();
