// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, act as rtlAct } from '@testing-library/react';
import { CatInteractionPrompt, CatPet } from './CatPet.js';
import { CatInteractionStore } from './catInteraction.js';
import { createCatBrain } from './catFsm.js';
import { CAT_HOUSE_CONFIG, type CatState } from './catTypes.js';
import { mountScene } from './catTestUtils.js';

const rng = () => 0.5;

function setup(isSleepTime: boolean, player: { x: number; z: number }) {
  const store = new CatInteractionStore();
  const states: CatState[] = [];
  const playerRef = { x: player.x, y: 1.65, z: player.z };
  const node = (sleep: boolean) => (
    <CatPet
      isSleepTime={sleep}
      store={store}
      rng={rng}
      getPlayerPosition={() => playerRef}
      onStateChange={(s) => states.push(s)}
    />
  );
  return { store, states, playerRef, node };
}

const catSpawn = createCatBrain({ isSleepTime: false, rng });

afterEach(() => vi.useRealTimers());

describe('CatInteractionPrompt', () => {
  it('shows [E] Pet Cat only while the store reports a pettable cat', () => {
    const store = new CatInteractionStore();
    render(<CatInteractionPrompt store={store} />);
    expect(screen.queryByTestId('cat-pet-prompt')).toBeNull();
    rtlAct(() => store.setStatus(true, false));
    expect(screen.getByTestId('cat-pet-prompt').textContent).toBe('[E] Pet Cat');
    rtlAct(() => store.setStatus(false, false));
    expect(screen.queryByTestId('cat-pet-prompt')).toBeNull();
  });

  it('shows a quiet notice (not the pet prompt) when E is pressed near a sleeping cat', () => {
    vi.useFakeTimers();
    const store = new CatInteractionStore();
    render(<CatInteractionPrompt store={store} />);
    rtlAct(() => store.setStatus(false, true));
    expect(screen.queryByTestId('cat-pet-prompt')).toBeNull();
    rtlAct(() => {
      expect(store.pokeSleepingCat()).toBe(true);
    });
    expect(screen.getByTestId('cat-sleeping-notice').textContent).toBe('Shh... the cat is sleeping');
    rtlAct(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.queryByTestId('cat-sleeping-notice')).toBeNull();
  });
});

describe('CatInteractionStore E-key rules', () => {
  it('only accepts a pet request when eligible and consumes it once', () => {
    const store = new CatInteractionStore();
    expect(store.requestPet()).toBe(false);
    expect(store.consumePetRequest()).toBe(false);
    store.setStatus(true, false);
    expect(store.requestPet()).toBe(true);
    expect(store.consumePetRequest()).toBe(true);
    expect(store.consumePetRequest()).toBe(false);
    expect(store.pokeSleepingCat()).toBe(false);
  });
});

describe('CatPet scene integration', () => {
  it('sits near the player, exposes the pet prompt, pets on E, and releases when the player leaves', async () => {
    const { store, states, playerRef, node } = setup(false, {
      x: catSpawn.x + 2,
      z: catSpawn.z
    });
    const mounted = await mountScene(node(false));
    await mounted.frames(3);
    expect(states[0]).toBe('IDLE_PAUSE');
    expect(states).toContain('SITTING');
    expect(store.getSnapshot().canPet).toBe(true);

    expect(store.requestPet()).toBe(true);
    await mounted.frames(2);
    expect(states[states.length - 1]).toBe('PETTING');
    // petting is not retriggerable mid-reaction
    expect(store.getSnapshot().canPet).toBe(false);
    expect(store.requestPet()).toBe(false);

    await mounted.frames(70, 33); // > 1.8s
    expect(states[states.length - 1]).toBe('SITTING');

    playerRef.x = catSpawn.x + 20;
    await mounted.frames(3);
    expect(states[states.length - 1]).toBe('WANDERING');
    expect(store.getSnapshot().canPet).toBe(false);
    expect(mounted.errors).toEqual([]);
    await mounted.unmount();
  });

  it('does not offer petting when the player is out of range', async () => {
    const { store, states, node } = setup(false, { x: catSpawn.x + 8, z: catSpawn.z });
    const mounted = await mountScene(node(false));
    await mounted.frames(5);
    expect(states).not.toContain('SITTING');
    expect(store.getSnapshot().canPet).toBe(false);
    expect(store.requestPet()).toBe(false);
    await mounted.unmount();
  });

  it('spawns asleep when mounted during the sleep window and ignores the player and E', async () => {
    const anchor = CAT_HOUSE_CONFIG.sleepAnchorPosition;
    const { store, states, node } = setup(true, { x: anchor[0] + 1, z: anchor[2] });
    const mounted = await mountScene(node(true));
    await mounted.frames(5);
    expect(states).toEqual(['SLEEPING']);
    expect(store.getSnapshot().canPet).toBe(false);
    expect(store.getSnapshot().nearSleepingCat).toBe(true);
    expect(store.requestPet()).toBe(false);
    expect(store.pokeSleepingCat()).toBe(true);
    await mounted.frames(3);
    expect(states).toEqual(['SLEEPING']);
    const root = mounted.scene.getObjectByName('CatRoot')!;
    expect(root.position.x).toBeCloseTo(anchor[0], 3);
    expect(root.position.z).toBeCloseTo(anchor[2], 3);
    await mounted.unmount();
  });

  it('goes to bed when the clock enters the sleep window and wakes at 07:00', async () => {
    const { states, node } = setup(false, { x: 100, z: 100 });
    const mounted = await mountScene(node(false));
    await mounted.frames(2);
    await mounted.render(node(true));
    await mounted.frames(3);
    expect(states).toContain('GOING_TO_SLEEP');
    await mounted.frames(450, 33);
    expect(states[states.length - 1]).toBe('SLEEPING');
    await mounted.render(node(false));
    await mounted.frames(3);
    expect(states[states.length - 1]).toBe('WANDERING');
    await mounted.unmount();
  }, 60000);
});
