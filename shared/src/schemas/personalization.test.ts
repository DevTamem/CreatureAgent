import { describe, it, expect } from 'vitest';
import {
  CreatureWearablesSchema,
  DeskAccessoriesSchema,
  DeskStickyNoteSchema,
  CREATURE_HEADWEAR_CATALOG,
  CREATURE_EYEWEAR_CATALOG,
  CREATURE_NECKWEAR_CATALOG,
  CREATURE_HANDHELD_CATALOG,
  DESK_PLANTS_CATALOG,
  DESK_TOYS_CATALOG,
  DESK_KEYBOARDS_CATALOG,
  DESK_POSTERS_CATALOG,
  AgentSchema,
  DeskSchema
} from '../index.js';

describe('Personalization Schemas & Catalogs (Phase 21.1)', () => {
  describe('CreatureWearablesSchema', () => {
    it('applies default "none" values when given an empty object', () => {
      const parsed = CreatureWearablesSchema.parse({});
      expect(parsed).toEqual({
        headwear: 'none',
        eyewear: 'none',
        neckwear: 'none',
        handheld: 'none'
      });
    });

    it('accepts valid items across all catalogs', () => {
      for (const headwear of CREATURE_HEADWEAR_CATALOG) {
        for (const eyewear of CREATURE_EYEWEAR_CATALOG) {
          const parsed = CreatureWearablesSchema.parse({ headwear, eyewear });
          expect(parsed.headwear).toBe(headwear);
          expect(parsed.eyewear).toBe(eyewear);
        }
      }

      for (const neckwear of CREATURE_NECKWEAR_CATALOG) {
        for (const handheld of CREATURE_HANDHELD_CATALOG) {
          const parsed = CreatureWearablesSchema.parse({ neckwear, handheld });
          expect(parsed.neckwear).toBe(neckwear);
          expect(parsed.handheld).toBe(handheld);
        }
      }
    });

    it('rejects arbitrary paths, URLs, and unknown identifiers (security invariant)', () => {
      const maliciousPayloads = [
        { headwear: '../../models/malicious_hat.glb' },
        { eyewear: 'https://attacker.com/visor.gltf' },
        { neckwear: '/etc/passwd' },
        { handheld: 'sombrero' }
      ];

      for (const payload of maliciousPayloads) {
        expect(() => CreatureWearablesSchema.parse(payload)).toThrow();
      }
    });
  });

  describe('DeskAccessoriesSchema', () => {
    it('applies default catalog values when given an empty object', () => {
      const parsed = DeskAccessoriesSchema.parse({});
      expect(parsed).toEqual({
        plant: 'none',
        toy: 'none',
        keyboard: 'default_office',
        poster: 'none'
      });
    });

    it('accepts valid desk accessories', () => {
      for (const plant of DESK_PLANTS_CATALOG) {
        const parsed = DeskAccessoriesSchema.parse({ plant });
        expect(parsed.plant).toBe(plant);
      }
      for (const toy of DESK_TOYS_CATALOG) {
        const parsed = DeskAccessoriesSchema.parse({ toy });
        expect(parsed.toy).toBe(toy);
      }
      for (const keyboard of DESK_KEYBOARDS_CATALOG) {
        const parsed = DeskAccessoriesSchema.parse({ keyboard });
        expect(parsed.keyboard).toBe(keyboard);
      }
      for (const poster of DESK_POSTERS_CATALOG) {
        const parsed = DeskAccessoriesSchema.parse({ poster });
        expect(parsed.poster).toBe(poster);
      }
    });

    it('rejects arbitrary paths and unknown items for desk accessories', () => {
      expect(() => DeskAccessoriesSchema.parse({ plant: 'oak_tree' })).toThrow();
      expect(() => DeskAccessoriesSchema.parse({ keyboard: '/dev/tty0' })).toThrow();
      expect(() => DeskAccessoriesSchema.parse({ poster: 'https://cdn.example.com/poster.png' })).toThrow();
    });

    it('parses valid sticky note and enforces text limit of 120 characters', () => {
      const validNote = DeskStickyNoteSchema.parse({
        text: 'Fix the compiler warning on line 42!',
        color: '#bae6fd'
      });
      expect(validNote.text).toBe('Fix the compiler warning on line 42!');
      expect(validNote.color).toBe('#bae6fd');

      // Default color is yellow
      const defaultColorNote = DeskStickyNoteSchema.parse({ text: 'Meeting at 3' });
      expect(defaultColorNote.color).toBe('#fef08a');

      // Exceeding 120 chars throws
      const tooLongText = 'a'.repeat(121);
      expect(() => DeskStickyNoteSchema.parse({ text: tooLongText })).toThrow();

      // Exactly 120 chars passes
      const exactText = 'a'.repeat(120);
      expect(DeskStickyNoteSchema.parse({ text: exactText }).text).toHaveLength(120);

      // Invalid color throws
      expect(() => DeskStickyNoteSchema.parse({ color: '#ffffff' })).toThrow();
    });
  });

  describe('AgentSchema & DeskSchema Integration', () => {
    it('allows optional wearables on AgentSchema', () => {
      const agent = AgentSchema.parse({
        id: 'agent-1',
        name: 'Personalized Fox',
        speciesId: 'species-fox',
        appearanceId: 'appearance-amber',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        wearables: {
          headwear: 'beanie',
          eyewear: 'nerd_glasses',
          neckwear: 'winter_scarf',
          handheld: 'rubber_duck'
        }
      });

      expect(agent.wearables).toEqual({
        headwear: 'beanie',
        eyewear: 'nerd_glasses',
        neckwear: 'winter_scarf',
        handheld: 'rubber_duck'
      });
    });

    it('allows optional accessories on DeskSchema', () => {
      const desk = DeskSchema.parse({
        id: 'desk-1',
        name: 'Window Desk',
        position: { x: 0, y: 0, z: 0 },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        accessories: {
          plant: 'bonsai_tree',
          toy: 'mini_duck',
          keyboard: 'pastel_mechanical',
          poster: 'git_push',
          stickyNote: {
            text: 'Ship P21!',
            color: '#bbf7d0'
          }
        }
      });

      expect(desk.accessories?.plant).toBe('bonsai_tree');
      expect(desk.accessories?.keyboard).toBe('pastel_mechanical');
      expect(desk.accessories?.stickyNote?.text).toBe('Ship P21!');
    });
  });
});
