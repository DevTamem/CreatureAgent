import React, { useSyncExternalStore } from 'react';
import {
  PET_DISPLAY_NAMES,
  PET_SLEEPING_NOTICES,
  petInteractionStore,
  type PetInteractionStore
} from './petInteraction.js';

/**
 * Dynamic HUD prompt for the closest pet: `[E] Pet Cat` or `[E] Pet Puppy`,
 * plus the quiet `"Shh..."` notice near a sleeping pet.
 */
export function PetInteractionPrompt({
  store = petInteractionStore
}: {
  store?: PetInteractionStore;
}): React.JSX.Element | null {
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  if (snap.sleepingNotice && snap.sleepingNoticeTarget) {
    const kind = snap.sleepingNoticeTarget;
    return (
      <div className="world-interact-prompt" data-testid={`${kind}-sleeping-notice`} role="status">
        {PET_SLEEPING_NOTICES[kind]}
      </div>
    );
  }
  if (!snap.activePetTarget) return null;
  const kind = snap.activePetTarget;
  return (
    <div className="world-interact-prompt" data-testid={`${kind}-pet-prompt`} role="status">
      <kbd>E</kbd> Pet {PET_DISPLAY_NAMES[kind]}
    </div>
  );
}
