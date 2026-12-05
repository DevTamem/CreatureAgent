// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { DogPet } from './DogPet.js';
import { PetInteractionStore } from '../petInteraction.js';
import { PetInteractionPrompt } from '../PetInteractionPrompt.js';
import { SIT_ENTER_RADIUS, type DogState } from './dogTypes.js';
import { mountScene } from '../cat/catTestUtils.js';

describe('DogPet & unified PetInteractionStore', () => {
  it('sits near player, shows E Pet Puppy, and transitions to PETTING on request', async () => {
    const store = new PetInteractionStore();
    const states: DogState[] = [];
    let playerPos = { x: 5, y: 1.65, z: 9.5 }; // near break_center spawn (5, 0, 9.5)

    const mounted = await mountScene(
      <DogPet
        isSleepTime={false}
        getPlayerPosition={() => playerPos}
        onStateChange={(s) => states.push(s)}
        store={store}
      />
    );
    const ui = render(<PetInteractionPrompt store={store} />);

    await mounted.frames(3, 0.05);
    expect(states).toContain('SITTING');
    expect(store.getSnapshot().activePetTarget).toBe('dog');
    expect(ui.getByTestId('dog-pet-prompt').textContent).toContain('Pet Puppy');

    expect(store.requestPet()).toBe('dog');
    await mounted.frames(3, 0.05);
    expect(states[states.length - 1]).toBe('PETTING');

    playerPos = { x: 20, y: 1.65, z: 20 };
    await mounted.frames(3, 0.05);
    expect(store.getSnapshot().activePetTarget).toBeNull();

    ui.unmount();
    await mounted.unmount();
  });

  it('targets whichever pet is closest when both cat and dog are within range', () => {
    const store = new PetInteractionStore();
    store.setPetStatus('cat', true, false, 2.2);
    store.setPetStatus('dog', true, false, 1.1);
    expect(store.getSnapshot().activePetTarget).toBe('dog');
    expect(store.requestPet()).toBe('dog');
    expect(store.consumePetRequest('dog')).toBe(true);
    expect(store.consumePetRequest('cat')).toBe(false);

    store.setPetStatus('cat', true, false, 0.8);
    expect(store.getSnapshot().activePetTarget).toBe('cat');
    expect(store.requestPet()).toBe('cat');
    expect(store.consumePetRequest('cat')).toBe(true);
    expect(store.consumePetRequest('dog')).toBe(false);
  });

  it('shows sleeping notice for the closest sleeping pet when poked', () => {
    const store = new PetInteractionStore();
    store.setPetStatus('cat', false, true, SIT_ENTER_RADIUS);
    store.setPetStatus('dog', false, true, 1.0);
    expect(store.pokeSleepingPet()).toBe('dog');
    expect(store.getSnapshot().sleepingNotice).toBe(true);
    expect(store.getSnapshot().sleepingNoticeTarget).toBe('dog');
  });
});
