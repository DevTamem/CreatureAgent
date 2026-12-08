import { z } from 'zod';
import { AgentIdSchema, DeskIdSchema, IdSchema, SessionIdSchema, TaskIdSchema } from './id.js';
import { AgentStatusSchema, ProcessStatusSchema } from './status.js';
import { IsoDateTimeSchema } from './timestamp.js';
import { CreatureWearablesSchema } from './personalization.js';

export const APPROVED_PROFILE_IDS = [
  'mock',
  'antigravity',
  'gemini-cli',
  'claude-code',
  'aider',
  'codex'
] as const;

export const ApprovedProfileIdSchema = z
  .enum(['mock', 'antigravity', 'gemini-cli', 'claude-code', 'aider', 'codex'], {
    errorMap: () => ({
      message: `Profile must be one of: ${APPROVED_PROFILE_IDS.join(', ')}`
    })
  })
  .describe('Approved coding agent profile identifier');

export type ApprovedProfileId = z.infer<typeof ApprovedProfileIdSchema>;

export const WaitingReasonSchema = z.enum([
  'prompt_input',
  'permission_approval',
  'resource_wait',
  'network_wait',
  'other'
]);

export type WaitingReason = z.infer<typeof WaitingReasonSchema>;

export const CREATURE_VARIANT_IDS = ['pudding', 'stretch', 'chonk', 'bloop', 'sprout'] as const;

export const CreatureVariantSchema = z.enum(CREATURE_VARIANT_IDS, {
  errorMap: () => ({ message: `Variant must be one of: ${CREATURE_VARIANT_IDS.join(', ')}` })
});

export type CreatureVariantId = z.infer<typeof CreatureVariantSchema>;

export const DEFAULT_CREATURE_VARIANT: CreatureVariantId = 'pudding';

/** Safely coerces any persisted/unknown value to a valid variant id (defaults to 'pudding'). */
export function resolveCreatureVariantId(value: unknown): CreatureVariantId {
  const parsed = CreatureVariantSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_CREATURE_VARIANT;
}

export interface AppearanceOption {
  id: string;
  label: string;
  colorHex: string;
}

export interface CreatureSpeciesMeta {
  id: string;
  name: string;
  emoji: string;
  tagline: string;
  defaultRole: string;
  primaryColor: string;
  surfaceColor: string;
  appearances: readonly AppearanceOption[];
}

export const CREATURE_SPECIES_CATALOG: readonly CreatureSpeciesMeta[] = [
  {
    id: 'species-fox',
    name: 'Kit Fox',
    emoji: '🦊',
    tagline: 'Nimble full-stack builder with sharp instincts for refactoring',
    defaultRole: 'Full-Stack Builder',
    primaryColor: '#f97316',
    surfaceColor: '#ffedd5',
    appearances: [
      { id: 'appearance-amber', label: 'Amber Coat', colorHex: '#f97316' },
      { id: 'appearance-arctic', label: 'Arctic Frost', colorHex: '#38bdf8' },
      { id: 'appearance-starlight', label: 'Starlight Violet', colorHex: '#a855f7' }
    ]
  },
  {
    id: 'species-owl',
    name: 'Barn Owl',
    emoji: '🦉',
    tagline: 'Patient systems architect who spots edge cases in the dark',
    defaultRole: 'Systems Architect',
    primaryColor: '#8b5cf6',
    surfaceColor: '#ede9fe',
    appearances: [
      { id: 'appearance-midnight', label: 'Midnight Plum', colorHex: '#8b5cf6' },
      { id: 'appearance-snowy', label: 'Snowy Feather', colorHex: '#64748b' },
      { id: 'appearance-golden', label: 'Golden Crest', colorHex: '#eab308' }
    ]
  },
  {
    id: 'species-otter',
    name: 'River Otter',
    emoji: '🦦',
    tagline: 'Playful stream debugger who keeps data pipelines flowing',
    defaultRole: 'Backend & Data Engineer',
    primaryColor: '#06b6d4',
    surfaceColor: '#cffafe',
    appearances: [
      { id: 'appearance-lagoon', label: 'Lagoon Teal', colorHex: '#06b6d4' },
      { id: 'appearance-coral', label: 'Coral Reef', colorHex: '#f43f5e' },
      { id: 'appearance-kelp', label: 'Kelp Forest', colorHex: '#10b981' }
    ]
  },
  {
    id: 'species-dragon',
    name: 'Pocket Dragon',
    emoji: '🐉',
    tagline: 'High-energy compiler guardian who torches flaky builds',
    defaultRole: 'Performance & Build Specialist',
    primaryColor: '#10b981',
    surfaceColor: '#d1fae5',
    appearances: [
      { id: 'appearance-emerald', label: 'Emerald Scale', colorHex: '#10b981' },
      { id: 'appearance-crimson', label: 'Crimson Flame', colorHex: '#ef4444' },
      { id: 'appearance-cobalt', label: 'Cobalt Spark', colorHex: '#3b82f6' }
    ]
  },
  {
    id: 'species-capybara',
    name: 'Zen Capybara',
    emoji: '🦫',
    tagline: 'Unflappable reliability engineer who stays calm under load',
    defaultRole: 'Reliability & Security Guardian',
    primaryColor: '#d97706',
    surfaceColor: '#fef3c7',
    appearances: [
      { id: 'appearance-yuzu', label: 'Yuzu Citrus', colorHex: '#d97706' },
      { id: 'appearance-matcha', label: 'Matcha Breeze', colorHex: '#65a30d' },
      { id: 'appearance-berry', label: 'Berry Chill', colorHex: '#db2777' }
    ]
  },
  {
    id: 'species-axolotl',
    name: 'Pixel Axolotl',
    emoji: '🦎',
    tagline: 'Regenerative QA explorer who recovers fast from test failures',
    defaultRole: 'QA & Test Architect',
    primaryColor: '#ec4899',
    surfaceColor: '#fce7f3',
    appearances: [
      { id: 'appearance-sakura', label: 'Sakura Pink', colorHex: '#ec4899' },
      { id: 'appearance-nebula', label: 'Nebula Indigo', colorHex: '#6366f1' },
      { id: 'appearance-sunbeam', label: 'Sunbeam Gold', colorHex: '#f59e0b' }
    ]
  },
  {
    id: 'default',
    name: 'Office Sprite',
    emoji: '👾',
    tagline: 'Versatile digital companion ready for any coding quest',
    defaultRole: 'Engineer',
    primaryColor: '#6366f1',
    surfaceColor: '#e0e7ff',
    appearances: [
      { id: 'default', label: 'Classic Pixel', colorHex: '#6366f1' }
    ]
  }
] as const;

export const CREATURE_SPECIES_IDS = CREATURE_SPECIES_CATALOG.map((s) => s.id);
export const CREATURE_APPEARANCE_IDS = CREATURE_SPECIES_CATALOG.flatMap((s) =>
  s.appearances.map((a) => a.id)
);

/**
 * Verifies a string is a safe catalog identifier (alphanumeric, hyphens, underscores)
 * and never an arbitrary file path, URL, or model asset path.
 */
export function isSafeCatalogId(value: unknown): value is string {
  return typeof value === 'string' && IdSchema.safeParse(value).success;
}

export function getSpeciesMeta(speciesId: string | undefined | null): CreatureSpeciesMeta {
  const fallback = CREATURE_SPECIES_CATALOG[CREATURE_SPECIES_CATALOG.length - 1];
  if (!speciesId || !isSafeCatalogId(speciesId)) {
    return fallback;
  }
  return CREATURE_SPECIES_CATALOG.find((s) => s.id === speciesId) ?? fallback;
}

export interface ResolvedCreatureAppearance {
  species: CreatureSpeciesMeta;
  appearance: AppearanceOption;
  speciesId: string;
  appearanceId: string;
  primaryColor: string;
  surfaceColor: string;
  isFallbackSpecies: boolean;
  isFallbackAppearance: boolean;
}

/**
 * Resolves a creature's species and appearance from the finite catalog.
 * Unknown, malformed, or path-like IDs fall back safely to the default species/coat.
 */
export function resolveCreatureAppearance(
  speciesId: string | undefined | null,
  appearanceId: string | undefined | null
): ResolvedCreatureAppearance {
  const fallbackSpecies = CREATURE_SPECIES_CATALOG[CREATURE_SPECIES_CATALOG.length - 1];
  const matchedSpecies =
    speciesId && isSafeCatalogId(speciesId)
      ? CREATURE_SPECIES_CATALOG.find((s) => s.id === speciesId)
      : undefined;
  const species = matchedSpecies ?? fallbackSpecies;
  const isFallbackSpecies = !matchedSpecies;

  const matchedAppearance =
    appearanceId && isSafeCatalogId(appearanceId)
      ? species.appearances.find((a) => a.id === appearanceId)
      : undefined;
  const appearance = matchedAppearance ?? species.appearances[0];
  const isFallbackAppearance = !matchedAppearance;

  return {
    species,
    appearance,
    speciesId: species.id,
    appearanceId: appearance.id,
    primaryColor: appearance.colorHex,
    surfaceColor: species.surfaceColor,
    isFallbackSpecies,
    isFallbackAppearance
  };
}

export const AgentConfigSchema = z.object({
  id: AgentIdSchema,
  name: z.string().trim().min(1, 'Agent name cannot be empty').max(100, 'Agent name cannot exceed 100 characters'),
  role: z.string().trim().min(1, 'Agent role cannot be empty').default('Engineer'),
  speciesId: IdSchema.default('default'),
  appearanceId: IdSchema.default('default'),
  variant: CreatureVariantSchema.optional().catch(undefined),
  deskId: DeskIdSchema.nullable().optional(),
  profileId: ApprovedProfileIdSchema.default('mock'),
  workspace: z.string().trim().min(1, 'Workspace path cannot be empty').default('./workspaces/default'),
  repositoryId: IdSchema.nullable().optional(),
  wearables: CreatureWearablesSchema.optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  version: z.number().int().min(1).default(1),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  archivedAt: IsoDateTimeSchema.nullable().optional()
});

export type AgentConfig = z.infer<typeof AgentConfigSchema>;

export const AgentRuntimeStateSchema = z.object({
  agentId: AgentIdSchema,
  status: AgentStatusSchema.default('idle'),
  processStatus: ProcessStatusSchema.default('stopped'),
  currentTaskId: TaskIdSchema.nullable().optional(),
  currentSessionId: SessionIdSchema.nullable().optional(),
  startedAt: IsoDateTimeSchema.nullable().optional(),
  stoppedAt: IsoDateTimeSchema.nullable().optional(),
  exitCode: z.number().int().nullable().optional(),
  terminationSignal: z.string().nullable().optional(),
  waitingReason: WaitingReasonSchema.nullable().optional(),
  lastError: z.string().nullable().optional(),
  updatedAt: IsoDateTimeSchema
});

export type AgentRuntimeState = z.infer<typeof AgentRuntimeStateSchema>;

export const AgentSchema = z.object({
  id: AgentIdSchema,
  name: z.string().trim().min(1, 'Agent name cannot be empty').max(100, 'Agent name cannot exceed 100 characters'),
  role: z.string().trim().min(1, 'Agent role cannot be empty').default('Engineer'),
  speciesId: IdSchema.default('default'),
  appearanceId: IdSchema.default('default'),
  variant: CreatureVariantSchema.optional().catch(undefined),
  deskId: DeskIdSchema.nullable().optional(),
  profileId: ApprovedProfileIdSchema.default('mock'),
  workspace: z.string().trim().min(1, 'Workspace path cannot be empty').default('./workspaces/default'),
  repositoryId: IdSchema.nullable().optional(),
  wearables: CreatureWearablesSchema.optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  version: z.number().int().min(1).default(1),
  status: AgentStatusSchema.default('idle'),
  processStatus: ProcessStatusSchema.default('stopped'),
  currentTaskId: TaskIdSchema.nullable().optional(),
  currentSessionId: SessionIdSchema.nullable().optional(),
  startedAt: IsoDateTimeSchema.nullable().optional(),
  stoppedAt: IsoDateTimeSchema.nullable().optional(),
  exitCode: z.number().int().nullable().optional(),
  terminationSignal: z.string().nullable().optional(),
  waitingReason: WaitingReasonSchema.nullable().optional(),
  lastError: z.string().nullable().optional(),
  archivedAt: IsoDateTimeSchema.nullable().optional(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema
});

export type Agent = z.infer<typeof AgentSchema>;

const SafeAgentMetadataSchema = z
  .record(z.string(), z.unknown())
  .refine(
    (meta) => {
      const forbiddenKeys = ['modelPath', 'modelUrl', 'meshPath', 'meshUrl', 'gltfPath', 'glbPath'];
      return !forbiddenKeys.some((k) => k in meta);
    },
    {
      message:
        'Arbitrary model/mesh asset paths are not allowed; use finite speciesId and appearanceId catalog values'
    }
  )
  .optional();

export const CreateAgentSchema = z.object({
  id: AgentIdSchema.optional(),
  name: z.string().trim().min(1, 'Agent name cannot be empty').max(100, 'Agent name cannot exceed 100 characters'),
  role: z.string().trim().min(1, 'Agent role cannot be empty').default('Engineer'),
  speciesId: IdSchema.default('default'),
  appearanceId: IdSchema.default('default'),
  variant: CreatureVariantSchema.default('pudding'),
  deskId: DeskIdSchema.nullable().optional(),
  profileId: ApprovedProfileIdSchema.default('mock'),
  workspace: z.string().trim().min(1, 'Workspace path cannot be empty').default('./workspaces/default'),
  repositoryId: IdSchema.nullable().optional(),
  metadata: SafeAgentMetadataSchema
});

export type CreateAgentDto = z.input<typeof CreateAgentSchema>;
export type CreateAgentPayload = z.output<typeof CreateAgentSchema>;

export const UpdateAgentSchema = z
  .object({
    name: z.string().trim().min(1, 'Agent name cannot be empty').max(100, 'Agent name cannot exceed 100 characters').optional(),
    role: z.string().trim().min(1, 'Agent role cannot be empty').optional(),
    speciesId: IdSchema.optional(),
    appearanceId: IdSchema.optional(),
    variant: CreatureVariantSchema.optional(),
    deskId: DeskIdSchema.nullable().optional(),
    profileId: ApprovedProfileIdSchema.optional(),
    workspace: z.string().trim().min(1, 'Workspace path cannot be empty').optional(),
    repositoryId: IdSchema.nullable().optional(),
    metadata: SafeAgentMetadataSchema,
    confirmStop: z.boolean().optional(),
    displaceOccupant: z.boolean().optional()
  })
  .strict();

export type UpdateAgentDto = z.input<typeof UpdateAgentSchema>;

export const ArchiveAgentSchema = z
  .object({
    confirmStop: z.boolean().optional()
  })
  .strict();

export type ArchiveAgentDto = z.input<typeof ArchiveAgentSchema>;

export const ProcessStdinSchema = z.object({
  data: z.string({ required_error: 'data is required and must be a string' })
});

export type ProcessStdinDto = z.infer<typeof ProcessStdinSchema>;

export const ProcessResizeSchema = z.object({
  cols: z.number().int().min(1, 'cols must be at least 1').max(500, 'cols cannot exceed 500').default(80),
  rows: z.number().int().min(1, 'rows must be at least 1').max(500, 'rows cannot exceed 500').default(24)
});

export type ProcessResizeDto = z.infer<typeof ProcessResizeSchema>;

export const StopAgentProcessSchema = z.object({
  exitCode: z.number().int().optional(),
  signal: z.string().trim().optional(),
  force: z.boolean().optional(),
  timeoutMs: z.number().int().min(1).max(60000).optional()
});

export type StopAgentProcessDto = z.infer<typeof StopAgentProcessSchema>;

