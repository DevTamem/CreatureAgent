import { describe, expect, it } from 'vitest';
import { calculateOfficeSpeakerSpatialVolume } from '../audio/soundEngine.js';
import {
  buildInteractables,
  interactionPrompt,
  resolveInteraction
} from './interaction.js';
import { OFFICE_CORNER_SPEAKERS, OFFICE_SPEAKER_SWITCH } from './worldConfig.js';

describe('Office corner speakers', () => {
  it('defines 4 corner speakers inside the Main Open Office bounds', () => {
    expect(OFFICE_CORNER_SPEAKERS).toHaveLength(4);
    for (const speaker of OFFICE_CORNER_SPEAKERS) {
      expect(Math.abs(speaker.position[0])).toBeLessThan(7);
      expect(Math.abs(speaker.position[2])).toBeLessThan(6);
      expect(speaker.position[1]).toBeGreaterThan(2.0);
    }
  });

  it('computes full spatial volume inside Main Open Office and fades to 0 far away', () => {
    expect(calculateOfficeSpeakerSpatialVolume(0, 0)).toBe(1);
    expect(calculateOfficeSpeakerSpatialVolume(-6.5, 5.5)).toBe(1);
    const adjacent = calculateOfficeSpeakerSpatialVolume(-10, 0);
    expect(adjacent).toBeGreaterThan(0);
    expect(adjacent).toBeLessThan(1);
    expect(calculateOfficeSpeakerSpatialVolume(0, 15)).toBe(0);
    expect(calculateOfficeSpeakerSpatialVolume(Number.NaN, 0)).toBe(0);
  });

  it('registers the office speaker wall switch as an interactable with mute/unmute prompts', () => {
    const interactables = buildInteractables(new Map());
    const sw = interactables.find((it) => it.id === OFFICE_SPEAKER_SWITCH.id);
    expect(sw).toBeDefined();
    expect(sw!.type).toBe('speaker-switch');
    expect(resolveInteraction(sw!).kind).toBe('speaker_toggle');
    expect(interactionPrompt(sw!, { officeSpeakersEnabled: true })).toBe('Mute Office Speakers');
    expect(interactionPrompt(sw!, { officeSpeakersEnabled: false })).toBe('Unmute Office Speakers');
  });
});
