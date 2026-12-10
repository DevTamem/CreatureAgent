import React, { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CuboidCollider, RigidBody, interactionGroups } from '@react-three/rapier';
import { Html } from '@react-three/drei';
import { ObjectLabel } from './ObjectLabel.js';
import type { Agent, SystemMetrics, Task } from '@creature/shared';
import {
  CONFERENCE_CEILING_PROJECTOR,
  CONFERENCE_CHAIRS,
  CONFERENCE_CORNER_PLANTS,
  CONFERENCE_SPEAKERPHONE,
  CONFERENCE_TABLE,
  CONFERENCE_WHITEBOARD,
  DOORWAYS,
  LAYER,
  PALETTE,
  PROJECTOR_SCREEN,
  PROJECTOR_SLIDES,
  ROOMS,
  type ConferenceChairDef,
  type ConferenceCornerPlantDef,
  type ProjectorSlideTitle,
  type Vec3
} from './worldConfig.js';
import { formatBytesHuman } from '../utils/formatMetrics.js';
import {
  getSharedConferenceWhiteboardCanvas,
  type WhiteboardCanvas
} from './whiteboard/WhiteboardCanvas.js';
import { SoftBoxGeometry, ToonMaterial } from './toon/toonStyle.js';

const WORLD_GROUPS = interactionGroups(LAYER.WORLD, [LAYER.PLAYER]);

/** Maximum distance (m) from the projector screen at which the HTML presentation overlay renders. */
export const PROJECTOR_MAX_VISIBLE_DISTANCE = 11.2;

/**
 * Pure helper that determines whether the Conference Room projector HTML overlay should be
 * visible from a given camera position. Hides the DOM overlay when the player is far away or
 * in another room outside the Conference Room, preventing CSS3D bleed-through across walls.
 */
export function isProjectorScreenVisibleFrom(cameraPos: Vec3): boolean {
  const [px, py, pz] = PROJECTOR_SCREEN.position;
  const dist = Math.hypot(cameraPos[0] - px, cameraPos[1] - py, cameraPos[2] - pz);
  if (dist > PROJECTOR_MAX_VISIBLE_DISTANCE) {
    return false;
  }

  const confRoom = ROOMS.find((r) => r.id === 'conference');
  if (!confRoom) {
    return dist <= PROJECTOR_MAX_VISIBLE_DISTANCE;
  }

  const [cx, , cz] = confRoom.center;
  const [w, d] = confRoom.size;
  const inConferenceRoom =
    Math.abs(cameraPos[0] - cx) <= w / 2 + 0.35 &&
    Math.abs(cameraPos[2] - cz) <= d / 2 + 0.35;
  if (inConferenceRoom) {
    return true;
  }

  // Also allow visibility when standing inside the conference room doorway threshold looking in
  const confDoor = DOORWAYS.find((door) => door.id === 'door-conference');
  if (confDoor) {
    const [dx, , dz] = confDoor.position;
    const inDoorwayThreshold =
      cameraPos[0] <= dx + 0.3 &&
      cameraPos[0] >= cx + w / 2 - 0.5 &&
      Math.abs(cameraPos[2] - dz) <= confDoor.width / 2 + 0.25;
    if (inDoorwayThreshold) {
      return true;
    }
  }

  return false;
}

export function nextProjectorSlideIndex(currentIndex: number): number {
  const safe = Number.isFinite(currentIndex) && currentIndex >= 0 ? Math.floor(currentIndex) : 0;
  return (safe + 1) % PROJECTOR_SLIDES.length;
}

export function getProjectorSlideTitle(slideIndex: number): ProjectorSlideTitle {
  const safe =
    Number.isFinite(slideIndex) && slideIndex >= 0
      ? Math.floor(slideIndex) % PROJECTOR_SLIDES.length
      : 0;
  return PROJECTOR_SLIDES[safe]!;
}

function ConferenceChairModel({ def }: { def: ConferenceChairDef }): React.JSX.Element {
  const rotY = (def.rotationDeg * Math.PI) / 180;
  return (
    <group
      position={def.position}
      rotation={[0, rotY, 0]}
      name={`world-${def.id}`}
      userData={{ testId: `world-${def.id}`, chairId: def.id }}
    >
      {/* Seat cushion */}
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[0.48, 0.08, 0.48]} />
        <ToonMaterial  color={PALETTE.chair} />
      </mesh>
      {/* Backrest */}
      <mesh position={[0, 0.75, -0.21]} castShadow receiveShadow>
        <SoftBoxGeometry args={[0.48, 0.52, 0.08]} />
        <ToonMaterial  color={PALETTE.chair} />
      </mesh>
      {/* Pedestal column & base */}
      <mesh position={[0, 0.21, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.04, 0.42, 20]} />
        <ToonMaterial  color={PALETTE.monitor} />
      </mesh>
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.24, 0.24, 0.04, 20]} />
        <ToonMaterial  color={PALETTE.monitor} />
      </mesh>
    </group>
  );
}

function ConferenceTableModel(): React.JSX.Element {
  const [w, h, d] = CONFERENCE_TABLE.size;
  return (
    <RigidBody
      type="fixed"
      position={CONFERENCE_TABLE.position}
      colliders={false}
      name={CONFERENCE_TABLE.id}
      userData={{ testId: `world-${CONFERENCE_TABLE.id}`, tableId: CONFERENCE_TABLE.id }}
    >
      <CuboidCollider
        args={[w / 2, h / 2, d / 2]}
        position={[0, h / 2, 0]}
        collisionGroups={WORLD_GROUPS}
      />
      {/* Oval / rounded tabletop */}
      <mesh position={[0, h - 0.04, 0]} scale={[w / 2, 1, d / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[1, 0.96, 0.08, 24]} />
        <ToonMaterial  color={PALETTE.deskTop} />
      </mesh>
      {/* Center inlay strip */}
      <mesh position={[0, h + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w * 0.55, d * 0.28]} />
        <ToonMaterial  color={PALETTE.desk} outline={false} />
      </mesh>
      {/* Dual support pedestals */}
      <mesh position={[-w * 0.26, (h - 0.08) / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.22, 0.3, h - 0.08, 20]} />
        <ToonMaterial  color={PALETTE.desk} />
      </mesh>
      <mesh position={[w * 0.26, (h - 0.08) / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.22, 0.3, h - 0.08, 20]} />
        <ToonMaterial  color={PALETTE.desk} />
      </mesh>
    </RigidBody>
  );
}

export interface ProjectorSlideContentProps {
  slideIndex: number;
  agents: readonly Agent[];
  tasks: readonly Task[];
  metrics?: SystemMetrics | null;
  onCycleSlide?: () => void;
}

export function ProjectorSlideContent({
  slideIndex,
  agents,
  tasks,
  metrics,
  onCycleSlide
}: ProjectorSlideContentProps): React.JSX.Element {
  const safeIndex =
    Number.isFinite(slideIndex) && slideIndex >= 0
      ? Math.floor(slideIndex) % PROJECTOR_SLIDES.length
      : 0;
  const slideTitle = getProjectorSlideTitle(safeIndex);

  const completedTasks = tasks.filter((t) => t.status === 'completed').length;
  const runningTasks = tasks.filter((t) => t.status === 'in_progress').length;
  const pendingTasks = tasks.filter((t) => t.status === 'pending').length;
  const failedTasks = tasks.filter((t) => t.status === 'failed').length;
  const importedIssues = tasks.filter((t) => Boolean(t.issueNumber || t.externalIssueId)).length;
  const ciStatus = failedTasks > 0 ? 'FAILING' : runningTasks > 0 ? 'RUNNING' : 'PASSING';

  const activeAgents = agents.filter((a) => !a.archivedAt);

  return (
    <div
      className="world-projector-slide"
      data-testid="world-projector-slide"
      data-slide-index={String(safeIndex)}
      data-slide-title={slideTitle}
    >
      <div className="world-projector-header">
        <div>
          <span className="world-projector-kicker">
            📊 Conference Projector ({safeIndex + 1}/{PROJECTOR_SLIDES.length})
          </span>
          <h3
            className="world-projector-title"
            data-testid="world-projector-slide-title"
          >
            {slideTitle}
          </h3>
        </div>
        {onCycleSlide && (
          <button
            type="button"
            className="game-btn game-btn-xs game-btn-primary"
            onClick={(e) => {
              e.stopPropagation();
              onCycleSlide();
            }}
            data-testid="world-projector-cycle-btn"
          >
            Next Slide [E] ▸
          </button>
        )}
      </div>

      {slideTitle === 'PR Dashboard' && (
        <div data-testid="projector-view-pr-dashboard">
          <div className="world-projector-grid">
            <div className="world-projector-card">
              <div className="world-projector-card-label">CI PIPELINE STATUS</div>
              <div
                className="world-projector-card-value"
                data-testid="projector-ci-status"
                style={{
                  color:
                    ciStatus === 'FAILING'
                      ? '#dc2626'
                      : ciStatus === 'RUNNING'
                        ? '#d97706'
                        : '#059669'
                }}
              >
                ● {ciStatus}
              </div>
            </div>
            <div className="world-projector-card">
              <div className="world-projector-card-label">GITHUB ISSUES / PR TASKS</div>
              <div className="world-projector-card-value">
                {importedIssues} Linked · {completedTasks} Merged/Done
              </div>
            </div>
          </div>
          <div className="world-projector-summary">
            <div>
              • Open / In-Flight PR Quests: <strong>{runningTasks + pendingTasks}</strong> (
              {runningTasks} active, {pendingTasks} queued)
            </div>
            <div>
              • Build Verification Checks: <strong>{completedTasks} passed</strong> ·{' '}
              <strong>{failedTasks} failed</strong>
            </div>
          </div>
        </div>
      )}

      {slideTitle === 'Active Swarm Tasks' && (
        <div data-testid="projector-view-swarm-tasks">
          {activeAgents.length === 0 ? (
            <div className="world-projector-summary">
              No creature agents currently assigned. Recruit creatures at a workstation!
            </div>
          ) : (
            <div className="world-projector-agent-list">
              {activeAgents.slice(0, 4).map((agent) => {
                const isCoding =
                  agent.status === 'running' ||
                  agent.processStatus === 'starting' ||
                  agent.processStatus === 'running';
                const isReviewing = agent.status === 'waiting';
                const activityLabel = isCoding
                  ? '⌨️ Writing Code'
                  : isReviewing
                    ? '🔍 Reviewing / Waiting'
                    : '☕ Standby / Ready';
                return (
                  <div
                    key={agent.id}
                    className="world-projector-agent-row"
                    data-testid={`projector-swarm-agent-${agent.id}`}
                  >
                    <span>
                      <strong>{agent.name}</strong> <small>({agent.role})</small>
                    </span>
                    <span
                      className="game-pill"
                      style={{
                        background: isCoding
                          ? '#d1fae5'
                          : isReviewing
                            ? '#fef3c7'
                            : '#f1f5f9',
                        color: isCoding
                          ? '#065f46'
                          : isReviewing
                            ? '#92400e'
                            : '#334155'
                      }}
                    >
                      {activityLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {slideTitle === 'Backend Diagnostics' && (
        <div data-testid="projector-view-backend-diagnostics">
          <div className="world-projector-grid">
            <div className="world-projector-card">
              <div className="world-projector-card-label">CPU & MEMORY</div>
              <div className="world-projector-card-value">
                {(metrics?.cpuPercent ?? 0).toFixed(1)}% CPU ·{' '}
                {(metrics?.memoryRssMb ?? 0).toFixed(0)} MB RSS
              </div>
            </div>
            <div className="world-projector-card">
              <div className="world-projector-card-label">SQLITE & SUBAGENTS</div>
              <div className="world-projector-card-value">
                {formatBytesHuman(metrics?.dbSizeBytes ?? 0)} ·{' '}
                {metrics?.activeSubagents ?? activeAgents.filter((a) => a.status === 'running').length}{' '}
                Active
              </div>
            </div>
          </div>
          <div className="world-projector-summary">
            Cluster Health: <strong>{(metrics?.status ?? 'optimal').toUpperCase()}</strong> · Uptime:{' '}
            <strong>{Math.round(metrics?.uptimeSeconds ?? 0)}s</strong>
          </div>
        </div>
      )}

      <div className="world-projector-footer">
        <span>Press [E] to cycle slides</span>
        <span>[PR Dashboard] → [Active Swarm Tasks] → [Backend Diagnostics]</span>
      </div>
    </div>
  );
}

const TRAY_MARKERS = [
  { id: 'blue', color: '#2563eb', xOffset: -0.45 },
  { id: 'green', color: '#059669', xOffset: -0.18 },
  { id: 'red', color: '#dc2626', xOffset: 0.09 }
] as const;

export interface ConferenceWhiteboardModelProps {
  whiteboardCanvas?: WhiteboardCanvas;
}

/**
 * Interactive Conference Room East wall dry-erase whiteboard (`whiteboard-conference-1`)
 * at `[-8.15, 1.6, 0.8]` facing West (`[0, -Math.PI / 2, 0]`) with brushed silver aluminum frame
 * (`#94a3b8`), rounded cartoon corners, lower aluminum marker tray (`#64748b`) with 3 colorful
 * dry-erase markers + felt block eraser, and a glossy writing plane (`#f8fafc`) bound to a live
 * `THREE.CanvasTexture` (P20.1).
 */
export function ConferenceWhiteboardModel({
  whiteboardCanvas: externalCanvas
}: ConferenceWhiteboardModelProps = {}): React.JSX.Element {
  const [w, h, d] = CONFERENCE_WHITEBOARD.size;
  const cornerRadius = 0.04;
  const engine = useMemo(
    () => externalCanvas ?? getSharedConferenceWhiteboardCanvas(),
    [externalCanvas]
  );

  return (
    <RigidBody
      type="fixed"
      position={CONFERENCE_WHITEBOARD.position}
      rotation={CONFERENCE_WHITEBOARD.rotation}
      colliders={false}
      name={CONFERENCE_WHITEBOARD.id}
      userData={{
        testId: `world-${CONFERENCE_WHITEBOARD.id}`,
        interactableId: CONFERENCE_WHITEBOARD.id,
        position: CONFERENCE_WHITEBOARD.position,
        rotation: CONFERENCE_WHITEBOARD.rotation,
        size: CONFERENCE_WHITEBOARD.size
      }}
    >
      <CuboidCollider
        args={[w / 2, h / 2, d / 2]}
        position={[0, 0, 0]}
        collisionGroups={WORLD_GROUPS}
      />

      {/* Brushed silver aluminum outer frame (#94a3b8) */}
      <mesh
        position={[0, 0, 0]}
        castShadow
        receiveShadow
        name="world-whiteboard-frame"
        userData={{
          testId: 'world-whiteboard-frame',
          color: '#94a3b8',
          size: [w, h, d]
        }}
      >
        <SoftBoxGeometry args={[w - cornerRadius, h - cornerRadius, d]} />
        <ToonMaterial  color="#94a3b8" />
      </mesh>

      {/* Rounded cartoon corners along the four edges */}
      {(
        [
          [-w / 2 + cornerRadius / 2, -h / 2 + cornerRadius / 2],
          [w / 2 - cornerRadius / 2, -h / 2 + cornerRadius / 2],
          [-w / 2 + cornerRadius / 2, h / 2 - cornerRadius / 2],
          [w / 2 - cornerRadius / 2, h / 2 - cornerRadius / 2]
        ] as const
      ).map(([cx, cy], idx) => (
        <mesh
          key={`wb-corner-${idx}`}
          position={[cx, cy, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          name={`world-whiteboard-corner-${idx}`}
          castShadow
        >
          <cylinderGeometry args={[cornerRadius, cornerRadius, d, 20]} />
          <ToonMaterial  color="#94a3b8" />
        </mesh>
      ))}

      {/* Glossy white writing plane (#f8fafc) bound to dynamic Three.js CanvasTexture */}
      <mesh
        position={[0, 0, d / 2 + 0.003]}
        receiveShadow
        name="world-whiteboard-surface"
        userData={{
          testId: 'world-whiteboard-surface',
          color: '#f8fafc',
          hasTexture: Boolean(engine.texture),
          width: w - 0.12,
          height: h - 0.12
        }}
      >
        <planeGeometry args={[w - 0.12, h - 0.12]} />
        <ToonMaterial 
          map={engine.texture}
          color="#f8fafc" outline={false} />
      </mesh>

      {/* Lower aluminum marker tray (#64748b) holding 3 markers and a felt block eraser */}
      <group
        position={[0, -h / 2 - 0.03, d / 2 + 0.045]}
        name="world-whiteboard-tray"
        userData={{
          testId: 'world-whiteboard-tray',
          color: '#64748b',
          markerCount: TRAY_MARKERS.length,
          hasEraser: true
        }}
      >
        <mesh castShadow receiveShadow name="world-whiteboard-tray-ledge">
          <SoftBoxGeometry args={[w * 0.72, 0.04, 0.1]} />
          <ToonMaterial  color="#64748b" />
        </mesh>
        {/* Front lip on marker tray */}
        <mesh position={[0, 0.025, 0.042]} castShadow>
          <SoftBoxGeometry args={[w * 0.72, 0.03, 0.016]} />
          <ToonMaterial  color="#64748b" />
        </mesh>

        {/* 3 colorful dry-erase marker pens (blue, green, red) resting horizontally in tray */}
        {TRAY_MARKERS.map((marker) => (
          <group
            key={marker.id}
            position={[marker.xOffset, 0.034, 0.005]}
            rotation={[0, 0, Math.PI / 2]}
            name={`world-whiteboard-marker-${marker.id}`}
            userData={{
              testId: `world-whiteboard-marker-${marker.id}`,
              color: marker.color
            }}
          >
            {/* White marker barrel */}
            <mesh castShadow>
              <cylinderGeometry args={[0.014, 0.014, 0.14, 20]} />
              <ToonMaterial  color="#f8fafc" outline={false} />
            </mesh>
            {/* Colored cap */}
            <mesh position={[0, 0.06, 0]} castShadow>
              <cylinderGeometry args={[0.016, 0.016, 0.045, 20]} />
              <ToonMaterial  color={marker.color} outline={false} />
            </mesh>
          </group>
        ))}

        {/* Felt block eraser */}
        <group
          position={[0.45, 0.04, 0.005]}
          name="world-whiteboard-eraser"
          userData={{ testId: 'world-whiteboard-eraser' }}
        >
          <mesh position={[0, 0.01, 0]} castShadow>
            <SoftBoxGeometry args={[0.13, 0.032, 0.055]} />
            <ToonMaterial  color="#334155" />
          </mesh>
          <mesh position={[0, -0.01, 0]}>
            <SoftBoxGeometry args={[0.13, 0.014, 0.055]} />
            <ToonMaterial  color="#cbd5e1" />
          </mesh>
        </group>
      </group>

      <ObjectLabel
        position={[0, h / 2 + 0.24, 0]}
        data-testid="world-label-conference-whiteboard"
      >
        <span>🖍️ Conference Whiteboard</span>
        <small> · Draw on Whiteboard (E)</small>
      </ObjectLabel>
    </RigidBody>
  );
}

/** Ceiling-mounted projector unit aimed `-X` toward the West wall projector screen. */
function CeilingProjectorModel({ poweredOn = true }: { poweredOn?: boolean }): React.JSX.Element {
  const [px, py, pz] = CONFERENCE_CEILING_PROJECTOR.position;
  const [sx, sy, sz] = CONFERENCE_CEILING_PROJECTOR.size;
  const lensOffsetX = -sx / 2 - 0.072;
  const screenFrontX = PROJECTOR_SCREEN.position[0] + PROJECTOR_SCREEN.size[0] / 2;
  const dx = screenFrontX - (px + lensOffsetX);
  const dy = PROJECTOR_SCREEN.position[1] - py;
  const beamLength = Math.hypot(dx, dy);
  const beamPitch = Math.atan2(-dy, -dx);

  return (
    <group
      position={[px, py, pz]}
      name={CONFERENCE_CEILING_PROJECTOR.id}
      userData={{ testId: `world-${CONFERENCE_CEILING_PROJECTOR.id}`, poweredOn }}
    >
      {/* Ceiling mount plate & drop rod (ceiling is at Y = 3.2) */}
      <mesh position={[0, 3.2 - py - 0.02, 0]}>
        <cylinderGeometry args={[0.1, 0.12, 0.04, 16]} />
        <ToonMaterial color="#475569" />
      </mesh>
      <mesh position={[0, (3.2 - py) / 2, 0]} castShadow>
        <cylinderGeometry args={[0.032, 0.032, 3.2 - py, 12]} />
        <ToonMaterial color="#64748b" />
      </mesh>
      {/* Projector chassis */}
      <mesh castShadow receiveShadow>
        <SoftBoxGeometry args={[sx, sy, sz]} />
        <ToonMaterial color="#f8fafc" />
      </mesh>
      {/* Dark top accent plate */}
      <mesh position={[0, sy / 2 + 0.01, 0]}>
        <SoftBoxGeometry args={[sx * 0.72, 0.02, sz * 0.72]} />
        <ToonMaterial color="#334155" />
      </mesh>
      {/* Lens barrel facing -X toward the screen */}
      <mesh position={[-sx / 2 - 0.03, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.055, 0.065, 0.08, 16]} />
        <ToonMaterial color="#1e293b" />
      </mesh>
      {/* Glowing lens glass */}
      <mesh position={[lensOffsetX, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <circleGeometry args={[0.046, 16]} />
        <ToonMaterial
          color={poweredOn ? '#fef08a' : '#334155'}
          emissive={poweredOn ? '#fde047' : '#0f172a'}
          emissiveIntensity={poweredOn ? 1.2 : 0.1}
          outline={false}
        />
      </mesh>
      {/* Status LED */}
      <mesh position={[0, 0.02, sz / 2 + 0.005]}>
        <sphereGeometry args={[0.015, 10, 10]} />
        <ToonMaterial
          color={poweredOn ? '#34d399' : '#f59e0b'}
          emissive={poweredOn ? '#10b981' : '#d97706'}
          emissiveIntensity={poweredOn ? 1.0 : 0.5}
          outline={false}
        />
      </mesh>
      {/* Subtle volumetric light cone anchored at the lens and aimed at the West wall screen */}
      {poweredOn && (
        <group position={[lensOffsetX, 0, 0]} rotation={[0, 0, beamPitch]}>
          <mesh position={[-beamLength / 2, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[1.15, beamLength, 20, 1, true]} />
            <meshBasicMaterial
              color="#fef3c7"
              transparent
              opacity={0.07}
              depthWrite={false}
              side={2}
            />
          </mesh>
        </group>
      )}
    </group>
  );
}

/** Tall potted corner plant for the Conference Room. */
function ConferenceCornerPlantModel({ def }: { def: ConferenceCornerPlantDef }): React.JSX.Element {
  const potH = 0.44;
  return (
    <RigidBody
      type="fixed"
      position={def.position}
      colliders={false}
      name={def.id}
      userData={{ testId: `world-${def.id}`, propId: def.id }}
    >
      <CuboidCollider
        args={[def.radius * 0.85, def.height / 2, def.radius * 0.85]}
        position={[0, def.height / 2, 0]}
        collisionGroups={WORLD_GROUPS}
      />
      {/* Ceramic / terracotta pot */}
      <mesh position={[0, potH / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[def.radius * 0.72, def.radius * 0.55, potH, 16]} />
        <ToonMaterial color={def.potColor} />
      </mesh>
      {/* Soil disk */}
      <mesh position={[0, potH - 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[def.radius * 0.66, 14]} />
        <ToonMaterial color="#4a3525" outline={false} />
      </mesh>
      {def.variant === 'fiddle' ? (
        <group>
          <mesh position={[0, potH + 0.45, 0]} castShadow>
            <cylinderGeometry args={[0.04, 0.055, 0.9, 10]} />
            <ToonMaterial color="#6b4f3a" />
          </mesh>
          <mesh position={[0, potH + 0.95, 0]} castShadow>
            <icosahedronGeometry args={[0.38, 1]} />
            <ToonMaterial color={def.foliageColor} />
          </mesh>
          <mesh position={[-0.22, potH + 0.75, 0.14]} castShadow>
            <icosahedronGeometry args={[0.25, 1]} />
            <ToonMaterial color={def.foliageColor} />
          </mesh>
          <mesh position={[0.2, potH + 0.82, -0.15]} castShadow>
            <icosahedronGeometry args={[0.26, 1]} />
            <ToonMaterial color={def.foliageColor} />
          </mesh>
        </group>
      ) : (
        <group position={[0, potH, 0]}>
          {[0, 1, 2, 3, 4].map((idx) => {
            const angle = (idx * Math.PI * 2) / 5;
            const bladeH = 0.62 + (idx % 2) * 0.16;
            return (
              <mesh
                key={idx}
                position={[Math.cos(angle) * 0.09, bladeH / 2, Math.sin(angle) * 0.09]}
                rotation={[Math.sin(angle) * 0.12, angle, -Math.cos(angle) * 0.12]}
                castShadow
              >
                <SoftBoxGeometry args={[0.08, bladeH, 0.02]} />
                <ToonMaterial color={idx % 2 === 0 ? def.foliageColor : '#34d399'} />
              </mesh>
            );
          })}
        </group>
      )}
    </RigidBody>
  );
}

const LAPTOP_SEAT_SPECS = [
  { id: 'laptop-1', pos: [-13.85, 0.76, -2.42] as Vec3, rotY: Math.PI, color: '#94a3b8' },
  { id: 'laptop-2', pos: [-12.15, 0.76, -2.42] as Vec3, rotY: Math.PI + 0.12, color: '#64748b' },
  { id: 'laptop-3', pos: [-13.85, 0.76, -1.58] as Vec3, rotY: -0.1, color: '#94a3b8' }
] as const;

const NOTEBOOK_SEAT_SPECS = [
  { id: 'notebook-1', pos: [-12.15, 0.76, -1.58] as Vec3, rotY: 0.2, cover: '#fbbf24' },
  { id: 'notebook-2', pos: [-14.15, 0.76, -2.0] as Vec3, rotY: -Math.PI / 2, cover: '#38bdf8' }
] as const;

/** Tabletop accessories: interactive speakerphone puck (projector power), water pitcher & tumblers, laptops, notebooks. */
function ConferenceTabletopAccessories({
  projectorPoweredOn = true
}: {
  projectorPoweredOn?: boolean;
}): React.JSX.Element {
  const [sx, sy, sz] = CONFERENCE_SPEAKERPHONE.position;

  return (
    <group name="conference-tabletop-accessories">
      {/* Interactive Conference Speakerphone Puck in the center of the table */}
      <group
        position={[sx, sy, sz]}
        name={CONFERENCE_SPEAKERPHONE.id}
        userData={{
          testId: `world-${CONFERENCE_SPEAKERPHONE.id}`,
          interactableId: CONFERENCE_SPEAKERPHONE.id,
          projectorPoweredOn
        }}
      >
        <mesh position={[0, 0.025, 0]} castShadow>
          <cylinderGeometry args={[0.15, 0.17, 0.05, 20]} />
          <ToonMaterial color="#1e293b" />
        </mesh>
        {/* Glowing LED ring */}
        <mesh position={[0, 0.052, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.09, 0.125, 20]} />
          <ToonMaterial
            color={projectorPoweredOn ? '#34d399' : '#64748b'}
            emissive={projectorPoweredOn ? '#10b981' : '#475569'}
            emissiveIntensity={projectorPoweredOn ? 1.1 : 0.25}
            outline={false}
          />
        </mesh>
      </group>

      {/* Water pitcher & 3 tumblers on a wooden tray */}
      <group position={[-12.25, 0.76, -2.0]} name="conference-water-tray">
        <mesh position={[0, 0.012, 0]} receiveShadow>
          <SoftBoxGeometry args={[0.38, 0.024, 0.26]} />
          <ToonMaterial color={PALETTE.desk} />
        </mesh>
        {/* Pitcher */}
        <mesh position={[-0.08, 0.13, 0]} castShadow>
          <cylinderGeometry args={[0.055, 0.07, 0.22, 16]} />
          <ToonMaterial color="#bae6fd" transparent opacity={0.78} outline={false} />
        </mesh>
        {/* 3 small tumblers */}
        {[
          [0.08, -0.05],
          [0.08, 0.05],
          [0.14, 0]
        ].map(([gx, gz], idx) => (
          <mesh key={idx} position={[gx, 0.065, gz]} castShadow>
            <cylinderGeometry args={[0.028, 0.024, 0.08, 12]} />
            <ToonMaterial color="#e0f2fe" transparent opacity={0.82} outline={false} />
          </mesh>
        ))}
      </group>

      {/* Laptops at selected conference seats */}
      {LAPTOP_SEAT_SPECS.map((lap) => (
        <group key={lap.id} position={lap.pos} rotation={[0, lap.rotY, 0]}>
          {/* Base */}
          <mesh position={[0, 0.01, 0]} castShadow>
            <SoftBoxGeometry args={[0.32, 0.018, 0.22]} />
            <ToonMaterial color={lap.color} />
          </mesh>
          {/* Tilted screen */}
          <mesh position={[0, 0.11, -0.1]} rotation={[-0.25, 0, 0]} castShadow>
            <SoftBoxGeometry args={[0.32, 0.2, 0.014]} />
            <ToonMaterial color={lap.color} />
          </mesh>
          <mesh position={[0, 0.11, -0.091]} rotation={[-0.25, 0, 0]}>
            <planeGeometry args={[0.28, 0.16]} />
            <ToonMaterial color="#0f172a" emissive="#38bdf8" emissiveIntensity={0.25} outline={false} />
          </mesh>
        </group>
      ))}

      {/* Spiral notebooks & pens */}
      {NOTEBOOK_SEAT_SPECS.map((nb) => (
        <group key={nb.id} position={nb.pos} rotation={[0, nb.rotY, 0]}>
          <mesh position={[0, 0.012, 0]} castShadow>
            <SoftBoxGeometry args={[0.2, 0.02, 0.26]} />
            <ToonMaterial color={nb.cover} />
          </mesh>
          <mesh position={[0.13, 0.01, 0]} rotation={[Math.PI / 2, 0, 0.15]}>
            <cylinderGeometry args={[0.007, 0.007, 0.16, 8]} />
            <ToonMaterial color="#1e293b" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export interface ConferenceRoomPropsProps {
  slideIndex?: number;
  agents?: readonly Agent[];
  tasks?: readonly Task[];
  metrics?: SystemMetrics | null;
  onCycleSlide?: () => void;
  whiteboardCanvas?: WhiteboardCanvas;
  projectorPoweredOn?: boolean;
}

export function ConferenceRoomProps({
  slideIndex = 0,
  agents = [],
  tasks = [],
  metrics = null,
  onCycleSlide,
  whiteboardCanvas,
  projectorPoweredOn = true
}: ConferenceRoomPropsProps): React.JSX.Element {
  const [tx, ty, tz] = PROJECTOR_SCREEN.size;
  const safeIndex =
    Number.isFinite(slideIndex) && slideIndex >= 0
      ? Math.floor(slideIndex) % PROJECTOR_SLIDES.length
      : 0;
  const slideTitle = getProjectorSlideTitle(safeIndex);

  const visibilityHostRef = useRef<HTMLDivElement>(null);
  const camera = useThree((s) => s.camera);

  useFrame(() => {
    const el = visibilityHostRef.current;
    if (!el) return;
    const visible = isProjectorScreenVisibleFrom([
      camera.position.x,
      camera.position.y,
      camera.position.z
    ]);
    const flag = visible ? '1' : '0';
    if (el.dataset.visible !== flag) {
      el.dataset.visible = flag;
    }
  });

  return (
    <group
      name="world-conference-room-props"
      userData={{
        testId: 'world-conference-room-props',
        slideIndex: safeIndex,
        slideTitle
      }}
    >
      <ConferenceTableModel />
      <ConferenceTabletopAccessories projectorPoweredOn={projectorPoweredOn} />
      <CeilingProjectorModel poweredOn={projectorPoweredOn} />
      {CONFERENCE_CORNER_PLANTS.map((plant) => (
        <ConferenceCornerPlantModel key={plant.id} def={plant} />
      ))}
      {CONFERENCE_CHAIRS.map((chair) => (
        <ConferenceChairModel key={chair.id} def={chair} />
      ))}
      <ConferenceWhiteboardModel whiteboardCanvas={whiteboardCanvas} />

      {/* 16:9 Cartoon Low-Poly Wall Projector Screen mounted on the Conference Room west wall, facing +X */}
      <group
        position={PROJECTOR_SCREEN.position}
        name={`world-${PROJECTOR_SCREEN.id}`}
        userData={{
          testId: `world-${PROJECTOR_SCREEN.id}`,
          interactableId: PROJECTOR_SCREEN.id,
          slideIndex: safeIndex,
          slideTitle
        }}
      >
        {/* Warm wooden cartoon frame bezel matching TaskBoardModel & office furniture */}
        <mesh position={[-0.02, 0, 0]} castShadow receiveShadow>
          <SoftBoxGeometry args={[tx, ty + 0.16, tz + 0.16]} />
          <ToonMaterial  color={PALETTE.desk} />
        </mesh>
        {/* Inner cream trim border */}
        <mesh position={[0.0, 0, 0]}>
          <SoftBoxGeometry args={[tx, ty + 0.06, tz + 0.06]} />
          <ToonMaterial  color={PALETTE.trim} />
        </mesh>
        {/* Top cartoon projector roller housing + end caps */}
        <mesh position={[0.05, ty / 2 + 0.11, 0]} castShadow>
          <SoftBoxGeometry args={[0.18, 0.14, tz + 0.28]} />
          <ToonMaterial  color={PALETTE.monitor} />
        </mesh>
        {/* Bottom pull-bar & little pull ring handle */}
        <mesh position={[0.04, -ty / 2 - 0.08, 0]} castShadow>
          <SoftBoxGeometry args={[0.1, 0.07, tz + 0.18]} />
          <ToonMaterial  color={PALETTE.monitor} />
        </mesh>
        <mesh position={[0.08, -ty / 2 - 0.16, 0]}>
          <torusGeometry args={[0.045, 0.014, 6, 12]} />
          <ToonMaterial  color="#ffd166" />
        </mesh>
        {/* Illuminated warm cartoon projection canvas facing +X (also visible in 3D when far away) */}
        <mesh position={[tx / 2 + 0.005, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[tz, ty]} />
          <ToonMaterial
            color={projectorPoweredOn ? '#fff8ed' : '#e2e8f0'}
            emissive={projectorPoweredOn ? '#fef3c7' : '#000000'}
            emissiveIntensity={projectorPoweredOn ? 0.35 : 0}
            outline={false}
          />
        </mesh>
        {/* Low-poly 3D chart accent bars on the screen surface when projector is on */}
        {projectorPoweredOn && (
          <group position={[tx / 2 + 0.012, 0, 0]}>
            <mesh position={[0, 0.56, 0]}>
              <SoftBoxGeometry args={[0.01, 0.18, tz - 0.35]} />
              <meshBasicMaterial color="#fde68a" />
            </mesh>
            <mesh position={[0, -0.08, -0.7]}>
              <SoftBoxGeometry args={[0.01, 0.65, 1.1]} />
              <meshBasicMaterial color="#dbeafe" />
            </mesh>
            <mesh position={[0, -0.08, 0.7]}>
              <SoftBoxGeometry args={[0.01, 0.65, 1.1]} />
              <meshBasicMaterial color="#d1fae5" />
            </mesh>
          </group>
        )}

        {/* Interactive Drei <Html transform> surface gated by distance & room bounds */}
        {projectorPoweredOn && (
          <Html
            transform
            position={[tx / 2 + 0.025, 0, 0]}
            rotation={[0, Math.PI / 2, 0]}
            distanceFactor={2.6}
            zIndexRange={[15, 0]}
          >
            <div
              ref={visibilityHostRef}
              className="world-projector-visibility-host"
              data-testid="world-projector-visibility-host"
              data-visible="0"
            >
              <ProjectorSlideContent
                slideIndex={safeIndex}
                agents={agents}
                tasks={tasks}
                metrics={metrics}
                onCycleSlide={onCycleSlide}
              />
            </div>
          </Html>
        )}
      </group>
    </group>
  );
}
