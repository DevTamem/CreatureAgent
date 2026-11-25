import { z } from 'zod';

export const CREATURE_HEADWEAR_CATALOG = [
  'none',
  'propeller_cap',
  'studio_headphones',
  'wizard_hat',
  'beanie',
  'top_hat'
] as const;

export type CreatureHeadwear = (typeof CREATURE_HEADWEAR_CATALOG)[number];

export const CREATURE_EYEWEAR_CATALOG = [
  'none',
  'nerd_glasses',
  'cyber_visor',
  'sunglasses',
  'monocle'
] as const;

export type CreatureEyewear = (typeof CREATURE_EYEWEAR_CATALOG)[number];

export const CREATURE_NECKWEAR_CATALOG = [
  'none',
  'winter_scarf',
  'dev_lanyard',
  'bowtie'
] as const;

export type CreatureNeckwear = (typeof CREATURE_NECKWEAR_CATALOG)[number];

export const CREATURE_HANDHELD_CATALOG = [
  'none',
  'rubber_duck',
  'stylus_pen',
  'coffee_mug'
] as const;

export type CreatureHandheld = (typeof CREATURE_HANDHELD_CATALOG)[number];

export const DESK_PLANTS_CATALOG = [
  'none',
  'bonsai_tree',
  'succulent_pot',
  'cactus_terrace',
  'terrarium_globe'
] as const;

export type DeskPlant = (typeof DESK_PLANTS_CATALOG)[number];

export const DESK_TOYS_CATALOG = [
  'none',
  'mini_duck',
  'newtons_cradle',
  'retro_robot',
  'lava_lamp'
] as const;

export type DeskToy = (typeof DESK_TOYS_CATALOG)[number];

export const DESK_KEYBOARDS_CATALOG = [
  'default_office',
  'pastel_mechanical',
  'cyber_rgb_split',
  'retro_beige_terminal'
] as const;

export type DeskKeyboard = (typeof DESK_KEYBOARDS_CATALOG)[number];

export const DESK_POSTERS_CATALOG = [
  'none',
  'code_or_die',
  'git_push',
  'pixel_mountains',
  'coffee_syntax'
] as const;

export type DeskPoster = (typeof DESK_POSTERS_CATALOG)[number];

export const DESK_STICKY_NOTE_COLORS = [
  '#fef08a',
  '#bae6fd',
  '#fbcfe8',
  '#bbf7d0'
] as const;

export type DeskStickyNoteColor = (typeof DESK_STICKY_NOTE_COLORS)[number];

export const DeskStickyNoteSchema = z.object({
  text: z
    .string()
    .max(120, 'Sticky note text cannot exceed 120 characters')
    .default(''),
  color: z
    .enum(DESK_STICKY_NOTE_COLORS)
    .default('#fef08a')
});

export type DeskStickyNote = z.infer<typeof DeskStickyNoteSchema>;

export const CreatureWearablesSchema = z.object({
  headwear: z.enum(CREATURE_HEADWEAR_CATALOG).default('none'),
  eyewear: z.enum(CREATURE_EYEWEAR_CATALOG).default('none'),
  neckwear: z.enum(CREATURE_NECKWEAR_CATALOG).default('none'),
  handheld: z.enum(CREATURE_HANDHELD_CATALOG).default('none')
});

export type CreatureWearables = z.infer<typeof CreatureWearablesSchema>;

export const DeskAccessoriesSchema = z.object({
  plant: z.enum(DESK_PLANTS_CATALOG).default('none'),
  toy: z.enum(DESK_TOYS_CATALOG).default('none'),
  keyboard: z.enum(DESK_KEYBOARDS_CATALOG).default('default_office'),
  poster: z.enum(DESK_POSTERS_CATALOG).default('none'),
  stickyNote: DeskStickyNoteSchema.optional()
});

export type DeskAccessories = z.infer<typeof DeskAccessoriesSchema>;
