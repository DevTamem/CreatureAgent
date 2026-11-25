/**
 * Pure 3D office backend binding & visual state synchronization (P12).
 * Maps persisted backend Desks, Agents, and Tasks to 3D workstations, cartoon creature
 * anatomy specs, 5 truthful visual postures, and workstation monitor screen states.
 * Zero Three.js or React imports so all domain/visual bindings are unit-testable in Node.
 */
import type { Agent, CreatureWearables, Desk, DeskAccessories, Task } from '@creature/shared';
import {
  deriveVisualAgentStatus,
  resolveCreatureAppearance,
  type VisualAgentStatus
} from '../domain/creatures.js';
import { deskLocalToWorld } from './interaction.js';
import { describeAgent, type AgentPresentation } from './presentation.js';
import {
  type LockScreenBackgroundTheme,
  resolveLockScreenTheme
} from './lockScreenTexture.js';
import { resolveWorkstations, WORKSTATIONS, type Vec3, type Workstation } from './worldConfig.js';

export type WorkstationScreenState = 'vacant' | VisualAgentStatus;

export interface ScreenVisualSpec {
  state: WorkstationScreenState;
  lit: boolean;
  baseColor: string;
  emissiveColor: string;
  emissiveIntensity: number;
  ledColor: string;
  hasWallpaper: boolean;
  hasLockScreen: boolean;
  lockScreenTheme?: LockScreenBackgroundTheme;
  hasScrollingText: boolean;
  hasWaitingPrompt: boolean;
  hasCompletionBanner: boolean;
  hasErrorAlert: boolean;
}

export type CreaturePostureName = 'relaxed' | 'active' | 'questioning' | 'cheerful' | 'alerted';

export type CreatureOverheadIndicator =
  | 'none'
  | 'working_pulse'
  | 'question_mark'
  | 'celebration_star'
  | 'warning_bang';

export interface CreaturePostureSpec {
  status: VisualAgentStatus;
  postureName: CreaturePostureName;
  torsoTiltX: number;
  torsoOffsetY: number;
  headTiltX: number;
  headTiltZ: number;
  headYawY: number;
  leftArmPitchX: number;
  rightArmPitchX: number;
  armSpreadZ: number;
  indicator: CreatureOverheadIndicator;
}

export type CreatureEarStyle =
  | 'fox_pointed'
  | 'owl_tufts'
  | 'otter_round'
  | 'dragon_horns'
  | 'capybara_small'
  | 'axolotl_gills'
  | 'sprite_antenna';

export type CreatureTailStyle =
  | 'bushy'
  | 'feathered'
  | 'sleek'
  | 'spined'
  | 'none'
  | 'fin';

export interface CreatureSpeciesVisualSpec {
  speciesId: string;
  speciesName: string;
  appearanceId: string;
  appearanceLabel: string;
  primaryColor: string;
  surfaceColor: string;
  earStyle: CreatureEarStyle;
  tailStyle: CreatureTailStyle;
  hasWings: boolean;
  hasBeak: boolean;
  hasHeadProp: boolean;
}

export interface BoundWorkstation {
  ws: Workstation;
  deskName: string;
  occupied: boolean;
  agent: Agent | null;
  visualStatus: VisualAgentStatus | null;
  screen: ScreenVisualSpec;
  posture: CreaturePostureSpec | null;
  speciesVisuals: CreatureSpeciesVisualSpec | null;
  wearables: CreatureWearables | null;
  accessories: DeskAccessories;
  presentation: AgentPresentation | null;
  seatPosition: Vec3;
  headPosition: Vec3;
  /** Y rotation in radians so the seated creature faces the desktop monitor (+Z in desk local space). */
  rotationRad: number;
}

export const DEFAULT_DESK_ACCESSORIES: DeskAccessories = {
  plant: 'none',
  toy: 'none',
  keyboard: 'default_office',
  poster: 'none',
  stickyNote: undefined
};

/**
 * Resolves desk accessories with complete backward compatibility and safe fallback defaults.
 */
export function resolveDeskAccessories(
  accessories?: Partial<DeskAccessories> | null
): DeskAccessories {
  return {
    plant: accessories?.plant ?? 'none',
    toy: accessories?.toy ?? 'none',
    keyboard: accessories?.keyboard ?? 'default_office',
    poster: accessories?.poster ?? 'none',
    stickyNote: accessories?.stickyNote
      ? {
          text: accessories.stickyNote.text ?? '',
          color: accessories.stickyNote.color ?? '#fef08a'
        }
      : undefined
  };
}

export const DEFAULT_CREATURE_WEARABLES: CreatureWearables = {
  headwear: 'none',
  eyewear: 'none',
  neckwear: 'none',
  handheld: 'none'
};

/**
 * Resolves creature wearables with complete backward compatibility and default values.
 */
export function resolveCreatureWearables(
  wearables?: Partial<CreatureWearables> | null
): CreatureWearables {
  return {
    headwear: wearables?.headwear ?? 'none',
    eyewear: wearables?.eyewear ?? 'none',
    neckwear: wearables?.neckwear ?? 'none',
    handheld: wearables?.handheld ?? 'none'
  };
}

/**
 * Returns the monitor screen visual specification for a vacant or occupied workstation.
 */
export function getScreenVisualSpec(
  state: WorkstationScreenState,
  options?: { lockScreenTheme?: LockScreenBackgroundTheme }
): ScreenVisualSpec {
  switch (state) {
    case 'vacant':
      return {
        state: 'vacant',
        lit: false,
        baseColor: '#1b1d2e',
        emissiveColor: '#000000',
        emissiveIntensity: 0,
        ledColor: '#495057',
        hasWallpaper: false,
        hasLockScreen: false,
        hasScrollingText: false,
        hasWaitingPrompt: false,
        hasCompletionBanner: false,
        hasErrorAlert: false
      };
    case 'working':
      return {
        state: 'working',
        lit: true,
        baseColor: '#0f172a',
        emissiveColor: '#38bdf8',
        emissiveIntensity: 0.75,
        ledColor: '#38bdf8',
        hasWallpaper: false,
        hasLockScreen: false,
        hasScrollingText: true,
        hasWaitingPrompt: false,
        hasCompletionBanner: false,
        hasErrorAlert: false
      };
    case 'waiting':
      return {
        state: 'waiting',
        lit: true,
        baseColor: '#451a03',
        emissiveColor: '#fbbf24',
        emissiveIntensity: 0.7,
        ledColor: '#f59e0b',
        hasWallpaper: false,
        hasLockScreen: false,
        hasScrollingText: false,
        hasWaitingPrompt: true,
        hasCompletionBanner: false,
        hasErrorAlert: false
      };
    case 'completed':
      return {
        state: 'completed',
        lit: true,
        baseColor: '#064e3b',
        emissiveColor: '#34d399',
        emissiveIntensity: 0.75,
        ledColor: '#10b981',
        hasWallpaper: false,
        hasLockScreen: false,
        hasScrollingText: false,
        hasWaitingPrompt: false,
        hasCompletionBanner: true,
        hasErrorAlert: false
      };
    case 'error':
      return {
        state: 'error',
        lit: true,
        baseColor: '#450a0a',
        emissiveColor: '#f87171',
        emissiveIntensity: 0.8,
        ledColor: '#ef4444',
        hasWallpaper: false,
        hasLockScreen: false,
        hasScrollingText: false,
        hasWaitingPrompt: false,
        hasCompletionBanner: false,
        hasErrorAlert: true
      };
    case 'idle':
    default:
      return {
        state: 'idle',
        lit: true,
        baseColor: '#7bdff2',
        emissiveColor: '#7bdff2',
        emissiveIntensity: 0.45,
        ledColor: '#52b788',
        hasWallpaper: true,
        hasLockScreen: true,
        lockScreenTheme: options?.lockScreenTheme,
        hasScrollingText: false,
        hasWaitingPrompt: false,
        hasCompletionBanner: false,
        hasErrorAlert: false
      };
  }
}

/**
 * Maps each of the 5 authoritative visual agent statuses to a distinct 3D creature posture.
 */
export function getCreaturePostureSpec(status: VisualAgentStatus): CreaturePostureSpec {
  switch (status) {
    case 'working':
      return {
        status: 'working',
        postureName: 'active',
        torsoTiltX: 0.18,
        torsoOffsetY: 0,
        headTiltX: 0.1,
        headTiltZ: 0,
        headYawY: 0,
        leftArmPitchX: 0.85,
        rightArmPitchX: 0.85,
        armSpreadZ: 0.05,
        indicator: 'working_pulse'
      };
    case 'waiting':
      return {
        status: 'waiting',
        postureName: 'questioning',
        torsoTiltX: 0,
        torsoOffsetY: 0.01,
        headTiltX: -0.05,
        headTiltZ: 0.28,
        headYawY: 0.16,
        leftArmPitchX: 0.35,
        rightArmPitchX: 1.55,
        armSpreadZ: 0.12,
        indicator: 'question_mark'
      };
    case 'completed':
      return {
        status: 'completed',
        postureName: 'cheerful',
        torsoTiltX: -0.06,
        torsoOffsetY: 0.06,
        headTiltX: -0.16,
        headTiltZ: 0,
        headYawY: 0,
        leftArmPitchX: 2.45,
        rightArmPitchX: 2.45,
        armSpreadZ: 0.24,
        indicator: 'celebration_star'
      };
    case 'error':
      return {
        status: 'error',
        postureName: 'alerted',
        torsoTiltX: 0.12,
        torsoOffsetY: 0.02,
        headTiltX: 0.04,
        headTiltZ: -0.12,
        headYawY: 0,
        leftArmPitchX: 1.25,
        rightArmPitchX: 1.25,
        armSpreadZ: 0.35,
        indicator: 'warning_bang'
      };
    case 'idle':
    default:
      return {
        status: 'idle',
        postureName: 'relaxed',
        torsoTiltX: -0.08,
        torsoOffsetY: 0,
        headTiltX: 0,
        headTiltZ: 0,
        headYawY: 0,
        leftArmPitchX: 0.25,
        rightArmPitchX: 0.25,
        armSpreadZ: 0.08,
        indicator: 'none'
      };
  }
}

/**
 * Resolves species-specific cartoon low-poly anatomy and color palette for an agent.
 */
export function getCreatureSpeciesVisualSpec(
  speciesId: string | undefined | null,
  appearanceId: string | undefined | null
): CreatureSpeciesVisualSpec {
  const resolved = resolveCreatureAppearance(speciesId, appearanceId);
  const { species: meta, appearance, primaryColor } = resolved;

  switch (meta.id) {
    case 'species-fox':
      return {
        speciesId: meta.id,
        speciesName: meta.name,
        appearanceId: appearance?.id ?? 'default',
        appearanceLabel: appearance?.label ?? 'Default',
        primaryColor,
        surfaceColor: meta.surfaceColor,
        earStyle: 'fox_pointed',
        tailStyle: 'bushy',
        hasWings: false,
        hasBeak: false,
        hasHeadProp: false
      };
    case 'species-owl':
      return {
        speciesId: meta.id,
        speciesName: meta.name,
        appearanceId: appearance?.id ?? 'default',
        appearanceLabel: appearance?.label ?? 'Default',
        primaryColor,
        surfaceColor: meta.surfaceColor,
        earStyle: 'owl_tufts',
        tailStyle: 'feathered',
        hasWings: true,
        hasBeak: true,
        hasHeadProp: false
      };
    case 'species-otter':
      return {
        speciesId: meta.id,
        speciesName: meta.name,
        appearanceId: appearance?.id ?? 'default',
        appearanceLabel: appearance?.label ?? 'Default',
        primaryColor,
        surfaceColor: meta.surfaceColor,
        earStyle: 'otter_round',
        tailStyle: 'sleek',
        hasWings: false,
        hasBeak: false,
        hasHeadProp: false
      };
    case 'species-dragon':
      return {
        speciesId: meta.id,
        speciesName: meta.name,
        appearanceId: appearance?.id ?? 'default',
        appearanceLabel: appearance?.label ?? 'Default',
        primaryColor,
        surfaceColor: meta.surfaceColor,
        earStyle: 'dragon_horns',
        tailStyle: 'spined',
        hasWings: true,
        hasBeak: false,
        hasHeadProp: false
      };
    case 'species-capybara':
      return {
        speciesId: meta.id,
        speciesName: meta.name,
        appearanceId: appearance?.id ?? 'default',
        appearanceLabel: appearance?.label ?? 'Default',
        primaryColor,
        surfaceColor: meta.surfaceColor,
        earStyle: 'capybara_small',
        tailStyle: 'none',
        hasWings: false,
        hasBeak: false,
        hasHeadProp: true
      };
    case 'species-axolotl':
      return {
        speciesId: meta.id,
        speciesName: meta.name,
        appearanceId: appearance?.id ?? 'default',
        appearanceLabel: appearance?.label ?? 'Default',
        primaryColor,
        surfaceColor: meta.surfaceColor,
        earStyle: 'axolotl_gills',
        tailStyle: 'fin',
        hasWings: false,
        hasBeak: false,
        hasHeadProp: false
      };
    case 'default':
    default:
      return {
        speciesId: meta.id,
        speciesName: meta.name,
        appearanceId: appearance?.id ?? 'default',
        appearanceLabel: appearance?.label ?? 'Default',
        primaryColor,
        surfaceColor: meta.surfaceColor,
        earStyle: 'sprite_antenna',
        tailStyle: 'none',
        hasWings: false,
        hasBeak: false,
        hasHeadProp: false
      };
  }
}

/**
 * Resolves the authoritative desk-to-agent assignment for a list of workstations.
 * - Ignores missing or archived agents safely without throwing.
 * - Prefers active `agent.deskId === ws.deskId`, falling back to `desk.assignedAgentId`
 *   only when that agent is active and has not been reassigned to a different desk.
 * - Enforces a strict 1-to-1 workstation-to-agent mapping.
 */
export function bindWorkstationsToBackend(
  workstations: readonly Workstation[] = WORKSTATIONS,
  agents: readonly Agent[] = [],
  tasks: readonly Task[] = [],
  desks?: readonly Desk[]
): BoundWorkstation[] {
  const effectiveWorkstations =
    workstations.length > 0 ? workstations : resolveWorkstations(desks);

  const activeAgents = agents.filter((a) => Boolean(a) && !a.archivedAt);
  const activeAgentById = new Map<string, Agent>();
  for (const a of activeAgents) {
    activeAgentById.set(a.id, a);
  }

  const deskMetaById = new Map<string, Desk>();
  if (desks) {
    for (const d of desks) {
      if (d && d.id) deskMetaById.set(d.id, d);
    }
  }

  const claimedAgentIds = new Set<string>();

  return effectiveWorkstations.map((ws) => {
    const deskMeta = deskMetaById.get(ws.deskId);
    const deskName = deskMeta?.name ?? ws.name ?? ws.deskId;

    // 1. Primary authoritative resolution: active agent whose `deskId` matches `ws.deskId`
    let matchedAgent: Agent | null =
      activeAgents.find((a) => a.deskId === ws.deskId && !claimedAgentIds.has(a.id)) ?? null;

    // 2. Fallback resolution via Desk.assignedAgentId when agent is active and not assigned elsewhere
    if (!matchedAgent) {
      const candidateId = deskMeta?.assignedAgentId ?? ws.assignedAgentId ?? null;
      if (candidateId && !claimedAgentIds.has(candidateId)) {
        const candidate = activeAgentById.get(candidateId) ?? null;
        if (
          candidate &&
          (candidate.deskId === ws.deskId ||
            candidate.deskId === null ||
            candidate.deskId === undefined)
        ) {
          matchedAgent = candidate;
        }
      }
    }

    if (matchedAgent) {
      claimedAgentIds.add(matchedAgent.id);
    }

    const seatPosition = deskLocalToWorld(ws, [0, 0, -0.9]);
    const headPosition = deskLocalToWorld(ws, [0, 1.85, -0.9]);
    const rotationRad = (ws.rotationDeg * Math.PI) / 180;

    const accessories = resolveDeskAccessories(deskMeta?.accessories ?? ws.accessories);

    if (!matchedAgent) {
      return {
        ws,
        deskName,
        occupied: false,
        agent: null,
        visualStatus: null,
        screen: getScreenVisualSpec('vacant'),
        posture: null,
        speciesVisuals: null,
        wearables: null,
        accessories,
        presentation: null,
        seatPosition,
        headPosition,
        rotationRad
      };
    }

    const visualStatus = deriveVisualAgentStatus(matchedAgent, tasks);
    const lockScreenTheme = resolveLockScreenTheme(ws.deskId);
    const screen = getScreenVisualSpec(visualStatus, { lockScreenTheme });
    const posture = getCreaturePostureSpec(visualStatus);
    const speciesVisuals = getCreatureSpeciesVisualSpec(
      matchedAgent.speciesId,
      matchedAgent.appearanceId
    );
    const wearables = resolveCreatureWearables(matchedAgent.wearables);
    const presentation = describeAgent(matchedAgent, tasks);

    return {
      ws,
      deskName,
      occupied: true,
      agent: matchedAgent,
      visualStatus,
      screen,
      posture,
      speciesVisuals,
      wearables,
      accessories,
      presentation,
      seatPosition,
      headPosition,
      rotationRad
    };
  });
}

export type WorkstationComputerInspectionState =
  | 'empty_desk'
  | 'stopped_agent'
  | 'active_terminal';

export interface WorkstationComputerInspection {
  state: WorkstationComputerInspectionState;
  deskId: string;
  deskName: string;
  agentId: string | null;
  agent: Agent | null;
  sessionId: string | null;
  processStatus: Agent['processStatus'] | null;
  shouldPresentHiringModal: boolean;
  autoStartProcess: false;
}

/**
 * Maps desk ID → assigned agent ID → active terminal session for P13.1 workstation computer interaction.
 * - If desk is empty, indicates that the hiring interaction modal should be presented.
 * - If agent is stopped/crashed, returns `stopped_agent` with the agent's status and no auto-start.
 * - If agent is running/starting, returns `active_terminal` with the active session ID.
 * - Opening the workstation computer overlay never starts or stops a background process automatically.
 */
export function resolveWorkstationComputerInspection(
  deskId: string,
  agents: readonly Agent[] = [],
  desks?: readonly Desk[]
): WorkstationComputerInspection {
  const workstations = resolveWorkstations(desks);
  const boundList = bindWorkstationsToBackend(workstations, agents, [], desks);
  const bound = boundList.find((b) => b.ws.deskId === deskId);
  const deskName = bound?.deskName ?? desks?.find((d) => d.id === deskId)?.name ?? deskId;
  const agent = bound?.agent ?? null;

  if (!agent) {
    return {
      state: 'empty_desk',
      deskId,
      deskName,
      agentId: null,
      agent: null,
      sessionId: null,
      processStatus: null,
      shouldPresentHiringModal: true,
      autoStartProcess: false
    };
  }

  const isRunning = agent.processStatus === 'running' || agent.processStatus === 'starting';

  return {
    state: isRunning ? 'active_terminal' : 'stopped_agent',
    deskId,
    deskName,
    agentId: agent.id,
    agent,
    sessionId: agent.currentSessionId ?? null,
    processStatus: agent.processStatus,
    shouldPresentHiringModal: false,
    autoStartProcess: false
  };
}


