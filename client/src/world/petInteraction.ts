/**
 * Unified external store coordinating petting across multiple office pets (`cat`, `dog`).
 * Pressing `E` targets whichever pet is closest to the player, and the HUD prompt updates
 * dynamically (`E Pet Puppy` / `E Pet Cat`).
 */

export type PetKind = 'cat' | 'dog';

export interface PetEntryState {
  canPet: boolean;
  nearSleeping: boolean;
  distance: number;
}

export interface PetInteractionSnapshot {
  /** Closest pettable pet, or `null` if none are in petting range. */
  activePetTarget: PetKind | null;
  /** Closest sleeping pet if no pet is pettable and the player poked/is near one. */
  sleepingNoticeTarget: PetKind | null;
  /** True while the transient sleeping notice should be displayed. */
  sleepingNotice: boolean;
  /** Closest sleeping pet within range (even before poking). */
  nearSleepingTarget: PetKind | null;
}

type Listener = () => void;

const NOTICE_DURATION_MS = 1600;

export const PET_DISPLAY_NAMES: Readonly<Record<PetKind, string>> = {
  cat: 'Cat',
  dog: 'Puppy'
};

export const PET_SLEEPING_NOTICES: Readonly<Record<PetKind, string>> = {
  cat: 'Shh... the cat is sleeping',
  dog: 'Shh... the puppy is sleeping'
};

const EMPTY_ENTRY: PetEntryState = {
  canPet: false,
  nearSleeping: false,
  distance: Infinity
};

export class PetInteractionStore {
  private entries: Record<PetKind, PetEntryState> = {
    cat: { ...EMPTY_ENTRY },
    dog: { ...EMPTY_ENTRY }
  };
  private petRequests: Record<PetKind, boolean> = {
    cat: false,
    dog: false
  };
  private sleepingNoticeTarget: PetKind | null = null;
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<Listener>();
  private snapshot: PetInteractionSnapshot = {
    activePetTarget: null,
    sleepingNoticeTarget: null,
    sleepingNotice: false,
    nearSleepingTarget: null
  };

  getSnapshot = (): PetInteractionSnapshot => this.snapshot;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private pickClosest(predicate: (e: PetEntryState) => boolean): PetKind | null {
    let bestKind: PetKind | null = null;
    let bestDist = Infinity;
    for (const kind of ['cat', 'dog'] as const) {
      const entry = this.entries[kind];
      if (!predicate(entry)) continue;
      if (entry.distance < bestDist) {
        bestDist = entry.distance;
        bestKind = kind;
      }
    }
    return bestKind;
  }

  private recompute(): void {
    const activePetTarget = this.pickClosest((e) => e.canPet);
    const nearSleepingTarget = this.pickClosest((e) => e.nearSleeping);
    let noticeTarget = this.sleepingNoticeTarget;
    if (noticeTarget && !this.entries[noticeTarget].nearSleeping) {
      noticeTarget = null;
      this.sleepingNoticeTarget = null;
      if (this.noticeTimer) {
        clearTimeout(this.noticeTimer);
        this.noticeTimer = null;
      }
    }
    const sleepingNotice = noticeTarget !== null;
    if (
      activePetTarget === this.snapshot.activePetTarget &&
      noticeTarget === this.snapshot.sleepingNoticeTarget &&
      sleepingNotice === this.snapshot.sleepingNotice &&
      nearSleepingTarget === this.snapshot.nearSleepingTarget
    ) {
      return;
    }
    this.snapshot = {
      activePetTarget,
      sleepingNoticeTarget: noticeTarget,
      sleepingNotice,
      nearSleepingTarget
    };
    for (const l of [...this.listeners]) l();
  }

  setPetStatus(kind: PetKind, canPet: boolean, nearSleeping: boolean, distance: number): void {
    const prev = this.entries[kind];
    if (
      prev.canPet === canPet &&
      prev.nearSleeping === nearSleeping &&
      prev.distance === distance
    ) {
      return;
    }
    this.entries[kind] = { canPet, nearSleeping, distance };
    this.recompute();
  }

  /** Queues a pet for the closest pettable pet and returns which pet was targeted (or `null`). */
  requestPet(): PetKind | null {
    const target = this.snapshot.activePetTarget;
    if (!target) return null;
    this.petRequests[target] = true;
    return target;
  }

  consumePetRequest(kind: PetKind): boolean {
    const requested = this.petRequests[kind];
    this.petRequests[kind] = false;
    return requested;
  }

  /** `E` near a sleeping pet: show a quiet notice for the closest sleeping pet. */
  pokeSleepingPet(): PetKind | null {
    const target = this.snapshot.nearSleepingTarget;
    if (!target) return null;
    this.sleepingNoticeTarget = target;
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => {
      this.noticeTimer = null;
      this.sleepingNoticeTarget = null;
      this.recompute();
    }, NOTICE_DURATION_MS);
    this.recompute();
    return target;
  }

  resetPet(kind: PetKind): void {
    this.entries[kind] = { ...EMPTY_ENTRY };
    this.petRequests[kind] = false;
    if (this.sleepingNoticeTarget === kind) {
      this.sleepingNoticeTarget = null;
      if (this.noticeTimer) {
        clearTimeout(this.noticeTimer);
        this.noticeTimer = null;
      }
    }
    this.recompute();
  }

  resetAll(): void {
    this.entries.cat = { ...EMPTY_ENTRY };
    this.entries.dog = { ...EMPTY_ENTRY };
    this.petRequests.cat = false;
    this.petRequests.dog = false;
    this.sleepingNoticeTarget = null;
    if (this.noticeTimer) {
      clearTimeout(this.noticeTimer);
      this.noticeTimer = null;
    }
    this.recompute();
  }
}

export const petInteractionStore = new PetInteractionStore();
