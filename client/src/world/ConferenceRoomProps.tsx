import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { CuboidCollider, RigidBody, interactionGroups } from '@react-three/rapier';
import { Html } from '@react-three/drei';
import { ObjectLabel } from './ObjectLabel.js';
import type { Agent, SystemMetrics, Task } from '@creature/shared';
import {
  CINEMA_DIMMER_SWITCH,
  CINEMA_RISERS,
  CINEMA_SEATS,
  CONFERENCE_CEILING_PROJECTOR,
  CONFERENCE_WHITEBOARD,
  DOORWAYS,
  LAYER,
  PROJECTOR_SCREEN,
  PROJECTOR_SLIDES,
  ROOMS,
  type CinemaSeatDef,
  type ProjectorSlideTitle,
  type Vec3
} from './worldConfig.js';
import {
  getSharedConferenceWhiteboardCanvas,
  type WhiteboardCanvas
} from './whiteboard/WhiteboardCanvas.js';
import { SoftBoxGeometry, ToonMaterial } from './toon/toonStyle.js';
import {
  CINEMA_YOUTUBE_CATEGORIES,
  DEFAULT_CINEMA_VIDEOS,
  buildYoutubeEmbedUrl,
  extractYoutubeVideoId,
  type YoutubeVideoItem
} from './cinema/cinemaYoutube.js';

const WORLD_GROUPS = interactionGroups(LAYER.WORLD, [LAYER.PLAYER]);

/** Maximum distance (m) from the cinema screen at which the HTML YouTube surface renders. */
export const PROJECTOR_MAX_VISIBLE_DISTANCE = 11.2;

/**
 * Pure helper that determines whether the Cinema Room screen HTML overlay should be
 * visible from a given camera position. Hides the DOM overlay when the player is far away or
 * in another room outside the Cinema Room, preventing CSS3D bleed-through across walls.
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

  // Also allow visibility when standing inside the cinema doorway threshold looking in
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

/** Plush crimson cinema recliner seat with angled backrest, headrest, armrests, and cupholders. */
function CinemaSeatModel({ def }: { def: CinemaSeatDef }): React.JSX.Element {
  const rotY = (def.rotationDeg * Math.PI) / 180;
  return (
    <RigidBody
      type="fixed"
      position={def.position}
      rotation={[0, rotY, 0]}
      colliders={false}
      name={`world-${def.id}`}
      userData={{
        testId: `world-${def.id}`,
        interactableId: def.id,
        seatId: def.id,
        row: def.row
      }}
    >
      <CuboidCollider
        args={[0.42, 0.5, 0.42]}
        position={[0, 0.5, 0]}
        collisionGroups={WORLD_GROUPS}
      />
      {/* Base plinth */}
      <mesh position={[0, 0.14, 0.02]} castShadow receiveShadow>
        <SoftBoxGeometry args={[0.66, 0.28, 0.62]} />
        <ToonMaterial color="#2a121b" />
      </mesh>
      {/* Plush crimson seat cushion */}
      <mesh position={[0, 0.34, 0.06]} castShadow receiveShadow>
        <SoftBoxGeometry args={[0.62, 0.16, 0.58]} />
        <ToonMaterial color="#9f1239" />
      </mesh>
      {/* Reclined cushioned backrest */}
      <mesh position={[0, 0.72, -0.24]} rotation={[-0.18, 0, 0]} castShadow receiveShadow>
        <SoftBoxGeometry args={[0.62, 0.68, 0.16]} />
        <ToonMaterial color="#be123c" />
      </mesh>
      {/* Padded headrest pillow */}
      <mesh position={[0, 1.04, -0.3]} rotation={[-0.12, 0, 0]} castShadow>
        <SoftBoxGeometry args={[0.5, 0.2, 0.14]} />
        <ToonMaterial color="#9f1239" />
      </mesh>
      {/* Left & Right velvet armrests with brass cupholder rings */}
      {([-0.36, 0.36] as const).map((ax, idx) => (
        <group key={idx} position={[ax, 0.52, 0.02]}>
          <mesh castShadow receiveShadow>
            <SoftBoxGeometry args={[0.12, 0.24, 0.68]} />
            <ToonMaterial color="#7f1d1d" />
          </mesh>
          <mesh position={[0, 0.13, 0.22]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.036, 0.008, 8, 16]} />
            <ToonMaterial color="#eab308" outline={false} />
          </mesh>
        </group>
      ))}
    </RigidBody>
  );
}

/** Split dark-walnut risers for the back row of cinema seats with glowing gold step edges. */
function CinemaRisersModel({ dimmed }: { dimmed: boolean }): React.JSX.Element {
  return (
    <group name="world-cinema-risers" userData={{ testId: 'world-cinema-risers' }}>
      {CINEMA_RISERS.map((riser) => {
        const [w, h, d] = riser.size;
        return (
          <RigidBody
            key={riser.id}
            type="fixed"
            position={riser.position}
            colliders={false}
            name={`world-${riser.id}`}
          >
            <CuboidCollider
              args={[w / 2, h / 2, d / 2]}
              position={[0, 0, 0]}
              collisionGroups={WORLD_GROUPS}
            />
            <mesh castShadow receiveShadow>
              <SoftBoxGeometry args={[w, h, d]} />
              <ToonMaterial color="#2b1620" />
            </mesh>
            {/* Glowing gold front step trim facing the screen (-X) */}
            <mesh position={[-w / 2 - 0.006, h / 2 - 0.025, 0]}>
              <boxGeometry args={[0.014, 0.024, d - 0.08]} />
              <ToonMaterial
                color="#fde68a"
                emissive="#f59e0b"
                emissiveIntensity={dimmed ? 1.1 : 0.55}
                outline={false}
              />
            </mesh>
          </RigidBody>
        );
      })}
    </group>
  );
}

/** Center burgundy carpet runner + glowing golden aisle guide lights along Z = -2.0. */
function CinemaAisleRunnerModel({ dimmed }: { dimmed: boolean }): React.JSX.Element {
  return (
    <group name="world-cinema-aisle" userData={{ testId: 'world-cinema-aisle' }}>
      {/* Plush burgundy aisle runner */}
      <mesh position={[-12.4, 0.008, -2.0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[8.4, 1.05]} />
        <ToonMaterial color="#4c1321" outline={false} />
      </mesh>
      {/* Left & Right glowing gold aisle guide strips */}
      {([-2.52, -1.48] as const).map((zPos, idx) => (
        <mesh key={idx} position={[-12.4, 0.014, zPos]}>
          <boxGeometry args={[8.2, 0.012, 0.032]} />
          <ToonMaterial
            color="#fef08a"
            emissive="#f59e0b"
            emissiveIntensity={dimmed ? 1.25 : 0.6}
            outline={false}
          />
        </mesh>
      ))}
    </group>
  );
}

/** Pleated red velvet theater curtains framing the giant 16:9 widescreen. */
function CinemaCurtainsModel({ screenHeight, screenWidth }: { screenHeight: number; screenWidth: number }): React.JSX.Element {
  const curtainH = screenHeight + 0.55;
  const pleats = [0, 0.14, 0.28, 0.42];
  return (
    <group name="world-cinema-curtains" userData={{ testId: 'world-cinema-curtains' }}>
      {/* Left & Right pleated velvet curtains */}
      {([-1, 1] as const).map((side) => (
        <group key={side} position={[0.06, 0.04, side * (screenWidth / 2 + 0.14)]}>
          {pleats.map((offset, idx) => (
            <mesh
              key={idx}
              position={[0.02 + (idx % 2) * 0.025, 0, side * offset]}
              castShadow
              receiveShadow
            >
              <cylinderGeometry args={[0.09, 0.105, curtainH, 12]} />
              <ToonMaterial color={idx % 2 === 0 ? '#881337' : '#9f1239'} />
            </mesh>
          ))}
          {/* Gold curtain tie-back band */}
          <mesh position={[0.06, -0.25, side * 0.2]}>
            <SoftBoxGeometry args={[0.08, 0.07, 0.54]} />
            <ToonMaterial color="#eab308" />
          </mesh>
        </group>
      ))}
      {/* Top draped valance curtain + gold trim bar */}
      <mesh position={[0.08, screenHeight / 2 + 0.22, 0]} castShadow>
        <SoftBoxGeometry args={[0.18, 0.28, screenWidth + 1.28]} />
        <ToonMaterial color="#881337" />
      </mesh>
      <mesh position={[0.17, screenHeight / 2 + 0.09, 0]}>
        <boxGeometry args={[0.02, 0.035, screenWidth + 1.24]} />
        <ToonMaterial color="#facc15" emissive="#ca8a04" emissiveIntensity={0.35} outline={false} />
      </mesh>
    </group>
  );
}

/** Wall-mounted Theater Dimmer Switch inside the Cinema Room East wall next to the doorway. */
function CinemaDimmerSwitchModel({ dimmed }: { dimmed: boolean }): React.JSX.Element {
  const [sx, sy, sz] = CINEMA_DIMMER_SWITCH.size;
  return (
    <group
      position={CINEMA_DIMMER_SWITCH.position}
      name={CINEMA_DIMMER_SWITCH.id}
      userData={{
        testId: `world-${CINEMA_DIMMER_SWITCH.id}`,
        interactableId: CINEMA_DIMMER_SWITCH.id,
        cinemaDimmed: dimmed
      }}
    >
      {/* Brushed dark brass wall plate */}
      <mesh castShadow receiveShadow>
        <SoftBoxGeometry args={[sx, sy, sz]} />
        <ToonMaterial color="#272038" />
      </mesh>
      {/* Dimmer slider track */}
      <mesh position={[-sx / 2 - 0.004, -0.01, 0]}>
        <boxGeometry args={[0.01, 0.12, 0.024]} />
        <ToonMaterial color="#0f172a" outline={false} />
      </mesh>
      {/* Dimmer slider handle (down in Movie Mode, up in Intermission) */}
      <mesh position={[-sx / 2 - 0.015, dimmed ? -0.04 : 0.035, 0]} castShadow>
        <SoftBoxGeometry args={[0.025, 0.034, 0.06]} />
        <ToonMaterial color="#eab308" />
      </mesh>
      {/* Status indicator LED */}
      <mesh position={[-sx / 2 - 0.008, 0.085, 0]}>
        <sphereGeometry args={[0.014, 10, 10]} />
        <ToonMaterial
          color={dimmed ? '#818cf8' : '#fde047'}
          emissive={dimmed ? '#6366f1' : '#f59e0b'}
          emissiveIntensity={1.2}
          outline={false}
        />
      </mesh>
      <ObjectLabel position={[-0.08, 0.24, 0]} data-testid="world-label-cinema-dimmer">
        <span>{dimmed ? '🌙 Movie Mode' : '💡 Intermission'}</span>
        <small> · Dimmer (E)</small>
      </ObjectLabel>
    </group>
  );
}

export interface ProjectorSlideContentProps {
  slideIndex: number;
  agents: readonly Agent[];
  tasks: readonly Task[];
  metrics?: SystemMetrics | null;
  onCycleSlide?: () => void;
  currentVideo?: YoutubeVideoItem | null;
  searchQuery?: string;
  searchResults?: readonly YoutubeVideoItem[];
  searchLoading?: boolean;
  cinemaDimmed?: boolean;
  onSearch?: (query: string) => void;
  onSelectVideo?: (video: YoutubeVideoItem) => void;
  onStopVideo?: () => void;
  onOpenRemote?: () => void;
  onToggleDimmer?: () => void;
}

export function ProjectorSlideContent({
  slideIndex,
  onCycleSlide,
  currentVideo = null,
  searchQuery = '',
  searchResults = DEFAULT_CINEMA_VIDEOS,
  searchLoading = false,
  cinemaDimmed = false,
  onSearch,
  onSelectVideo,
  onStopVideo,
  onOpenRemote,
  onToggleDimmer
}: ProjectorSlideContentProps): React.JSX.Element {
  const [localInput, setLocalInput] = useState(searchQuery);
  const safeIndex =
    Number.isFinite(slideIndex) && slideIndex >= 0
      ? Math.floor(slideIndex) % PROJECTOR_SLIDES.length
      : 0;
  const slideTitle = getProjectorSlideTitle(safeIndex);

  const handleOpenRemote = (e: React.MouseEvent): void => {
    e.stopPropagation();
    if (onOpenRemote) {
      onOpenRemote();
    } else if (onCycleSlide) {
      onCycleSlide();
    }
  };

  const handleInlineSearch = (e: React.FormEvent): void => {
    e.preventDefault();
    e.stopPropagation();
    const trimmed = localInput.trim();
    if (!trimmed) return;
    const directId = extractYoutubeVideoId(trimmed);
    if (directId && onSelectVideo) {
      onSelectVideo({
        videoId: directId,
        title: `YouTube Video (${directId})`,
        channel: 'YouTube',
        duration: 'VIDEO',
        views: 'Direct Link',
        thumbnail: `https://i.ytimg.com/vi/${directId}/hqdefault.jpg`
      });
    }
    onSearch?.(trimmed);
  };

  return (
    <div
      className={`world-projector-slide world-cinema-screen${currentVideo ? ' is-playing-video' : ''}`}
      data-testid="world-projector-slide"
      data-slide-index={String(safeIndex)}
      data-slide-title={currentVideo ? currentVideo.title : slideTitle}
      data-cinema-mode={currentVideo ? 'player' : 'browse'}
    >
      {!currentVideo && (
        <div className="cinema-screen-topbar">
          <div className="cinema-screen-brand">
            <span className="cinema-yt-dot">▶</span>
            <span className="cinema-screen-brand-text" data-testid="world-projector-slide-title">
              Creature Cinema · YouTube
            </span>
          </div>
          <div className="cinema-screen-actions">
            {onToggleDimmer && (
              <button
                type="button"
                className="cinema-screen-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleDimmer();
                }}
              >
                {cinemaDimmed ? '🌙 Movie' : '💡 Lights'}
              </button>
            )}
            <button
              type="button"
              className="cinema-screen-btn cinema-screen-btn-primary"
              onClick={handleOpenRemote}
              data-testid="world-projector-cycle-btn"
            >
              Remote [E]
            </button>
          </div>
        </div>
      )}

      {currentVideo ? (
        <div className="cinema-player-stage" data-testid="cinema-youtube-player">
          <iframe
            key={currentVideo.videoId}
            src={buildYoutubeEmbedUrl(currentVideo.videoId, true)}
            title={currentVideo.title}
            className="cinema-youtube-iframe"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>
      ) : (
        <div className="cinema-browse-stage" data-testid="cinema-youtube-browse">
          <form className="cinema-screen-search" onSubmit={handleInlineSearch}>
            <input
              type="text"
              className="cinema-screen-search-input"
              placeholder="Search YouTube or paste a video link..."
              value={localInput}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setLocalInput(e.target.value)}
            />
            <button
              type="submit"
              className="cinema-screen-btn cinema-screen-btn-primary"
              disabled={searchLoading}
            >
              {searchLoading ? '...' : 'Go'}
            </button>
          </form>

          <div className="cinema-screen-cats">
            {CINEMA_YOUTUBE_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className="cinema-screen-cat"
                onClick={(e) => {
                  e.stopPropagation();
                  setLocalInput(cat.query);
                  onSearch?.(cat.query);
                }}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="cinema-screen-grid">
            {searchResults.slice(0, 6).map((video) => (
              <button
                key={video.videoId}
                type="button"
                className="cinema-screen-card"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectVideo?.(video);
                }}
                data-testid={`cinema-screen-card-${video.videoId}`}
              >
                <div className="cinema-screen-thumb">
                  <img src={video.thumbnail} alt={video.title} loading="lazy" />
                  <span className="cinema-screen-dur">{video.duration}</span>
                </div>
                <div className="cinema-screen-card-title">{video.title}</div>
                <div className="cinema-screen-card-sub">{video.channel}</div>
              </button>
            ))}
          </div>
        </div>
      )}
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
 * Interactive dry-erase whiteboard (`whiteboard-conference-1`) mounted on the Main Open Office
 * South wall at `[0.5, 1.6, 5.95]` facing North (`[0, Math.PI, 0]`) between the Personal Office
 * door and the Breakroom door.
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
        <ToonMaterial color="#94a3b8" />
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
          <ToonMaterial color="#94a3b8" />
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
        <ToonMaterial map={engine.texture} color="#f8fafc" outline={false} />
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
          <ToonMaterial color="#64748b" />
        </mesh>
        {/* Front lip on marker tray */}
        <mesh position={[0, 0.025, 0.042]} castShadow>
          <SoftBoxGeometry args={[w * 0.72, 0.03, 0.016]} />
          <ToonMaterial color="#64748b" />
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
              <ToonMaterial color="#f8fafc" outline={false} />
            </mesh>
            {/* Colored cap */}
            <mesh position={[0, 0.06, 0]} castShadow>
              <cylinderGeometry args={[0.016, 0.016, 0.045, 20]} />
              <ToonMaterial color={marker.color} outline={false} />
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
            <ToonMaterial color="#334155" />
          </mesh>
          <mesh position={[0, -0.01, 0]}>
            <SoftBoxGeometry args={[0.13, 0.014, 0.055]} />
            <ToonMaterial color="#cbd5e1" />
          </mesh>
        </group>
      </group>

      <ObjectLabel
        position={[0, h / 2 + 0.24, 0]}
        data-testid="world-label-conference-whiteboard"
      >
        <span>🖍️ Office Whiteboard</span>
        <small> · Draw on Whiteboard (E)</small>
      </ObjectLabel>
    </RigidBody>
  );
}

/** Builds a 4-sided rectangular frustum BufferGeometry from the projector lens to the 4 screen corners. */
function buildProjectorFrustumGeometry(
  nearHalfH: number,
  nearHalfW: number,
  farX: number,
  farCenterY: number,
  farCenterZ: number,
  farHalfH: number,
  farHalfW: number
): THREE.BufferGeometry {
  // Near rectangle (at lens local origin x = 0)
  const nTL: [number, number, number] = [0, nearHalfH, -nearHalfW];
  const nTR: [number, number, number] = [0, nearHalfH, nearHalfW];
  const nBR: [number, number, number] = [0, -nearHalfH, nearHalfW];
  const nBL: [number, number, number] = [0, -nearHalfH, -nearHalfW];

  // Far rectangle (exact 4 corners of the 16:9 cinema screen in lens local coordinates)
  const fTL: [number, number, number] = [farX, farCenterY + farHalfH, farCenterZ - farHalfW];
  const fTR: [number, number, number] = [farX, farCenterY + farHalfH, farCenterZ + farHalfW];
  const fBR: [number, number, number] = [farX, farCenterY - farHalfH, farCenterZ + farHalfW];
  const fBL: [number, number, number] = [farX, farCenterY - farHalfH, farCenterZ - farHalfW];

  // 4 trapezoidal side faces (top, right, bottom, left) -> 8 triangles
  const positions = new Float32Array([
    // Top face
    ...nTL, ...nTR, ...fTR,
    ...nTL, ...fTR, ...fTL,
    // Right face (+Z)
    ...nTR, ...nBR, ...fBR,
    ...nTR, ...fBR, ...fTR,
    // Bottom face
    ...nBR, ...nBL, ...fBL,
    ...nBR, ...fBL, ...fBR,
    // Left face (-Z)
    ...nBL, ...nTL, ...fTL,
    ...nBL, ...fTL, ...fBL
  ]);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/** Ceiling-mounted cinema projector unit aimed `-X` toward the West wall widescreen. */
function CeilingProjectorModel({
  poweredOn = true,
  dimmed = false
}: {
  poweredOn?: boolean;
  dimmed?: boolean;
}): React.JSX.Element {
  const [px, py, pz] = CONFERENCE_CEILING_PROJECTOR.position;
  const [sx, sy, sz] = CONFERENCE_CEILING_PROJECTOR.size;
  const lensOffsetX = -sx / 2 - 0.072;
  const [screenTx, screenTy, screenTz] = PROJECTOR_SCREEN.size;
  const screenFrontX = PROJECTOR_SCREEN.position[0] + screenTx / 2;

  const frustumGeometry = useMemo(
    () =>
      buildProjectorFrustumGeometry(
        0.032,
        0.056,
        screenFrontX - (px + lensOffsetX),
        PROJECTOR_SCREEN.position[1] - py,
        PROJECTOR_SCREEN.position[2] - pz,
        screenTy / 2,
        screenTz / 2
      ),
    [lensOffsetX, px, py, pz, screenFrontX, screenTy, screenTz]
  );

  useEffect(() => {
    return () => {
      frustumGeometry.dispose();
    };
  }, [frustumGeometry]);

  return (
    <group
      position={[px, py, pz]}
      name={CONFERENCE_CEILING_PROJECTOR.id}
      userData={{ testId: `world-${CONFERENCE_CEILING_PROJECTOR.id}`, poweredOn }}
    >
      {/* Ceiling mount plate & drop rod (ceiling is at Y = 3.2) */}
      <mesh position={[0, 3.2 - py - 0.02, 0]}>
        <cylinderGeometry args={[0.1, 0.12, 0.04, 16]} />
        <ToonMaterial color="#334155" />
      </mesh>
      <mesh position={[0, (3.2 - py) / 2, 0]} castShadow>
        <cylinderGeometry args={[0.032, 0.032, 3.2 - py, 12]} />
        <ToonMaterial color="#475569" />
      </mesh>
      {/* Matte cinema projector chassis */}
      <mesh castShadow receiveShadow>
        <SoftBoxGeometry args={[sx, sy, sz]} />
        <ToonMaterial color="#1e1b2e" />
      </mesh>
      {/* Gold accent plate */}
      <mesh position={[0, sy / 2 + 0.01, 0]}>
        <SoftBoxGeometry args={[sx * 0.72, 0.02, sz * 0.72]} />
        <ToonMaterial color="#eab308" />
      </mesh>
      {/* Lens barrel facing -X toward the screen */}
      <mesh position={[-sx / 2 - 0.03, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.055, 0.065, 0.08, 16]} />
        <ToonMaterial color="#0f172a" />
      </mesh>
      {/* Glowing lens glass */}
      <mesh position={[lensOffsetX, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <circleGeometry args={[0.046, 16]} />
        <ToonMaterial
          color={poweredOn ? '#fef08a' : '#334155'}
          emissive={poweredOn ? '#fde047' : '#0f172a'}
          emissiveIntensity={poweredOn ? 1.3 : 0.1}
          outline={false}
        />
      </mesh>
      {/* Realistic rectangular 16:9 volumetric light frustum from lens to exact screen corners */}
      {poweredOn && (
        <mesh
          position={[lensOffsetX, 0, 0]}
          geometry={frustumGeometry}
          name="world-cinema-projector-beam"
        >
          <meshBasicMaterial
            color="#fef3c7"
            transparent
            opacity={dimmed ? 0.095 : 0.045}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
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
  cinemaDimmed?: boolean;
  currentVideo?: YoutubeVideoItem | null;
  searchQuery?: string;
  searchResults?: readonly YoutubeVideoItem[];
  searchLoading?: boolean;
  onSearch?: (query: string) => void;
  onSelectVideo?: (video: YoutubeVideoItem) => void;
  onStopVideo?: () => void;
  onOpenRemote?: () => void;
  onToggleDimmer?: () => void;
}

export function ConferenceRoomProps({
  slideIndex = 0,
  agents = [],
  tasks = [],
  metrics = null,
  onCycleSlide,
  whiteboardCanvas,
  projectorPoweredOn = true,
  cinemaDimmed = false,
  currentVideo = null,
  searchQuery = '',
  searchResults = DEFAULT_CINEMA_VIDEOS,
  searchLoading = false,
  onSearch,
  onSelectVideo,
  onStopVideo,
  onOpenRemote,
  onToggleDimmer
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
        slideTitle,
        cinemaDimmed
      }}
    >
      {/* Classic Cinema flooring runner, tiered risers, 2 rows of plush crimson seats, dimmer switch */}
      <CinemaAisleRunnerModel dimmed={cinemaDimmed} />
      <CinemaRisersModel dimmed={cinemaDimmed} />
      {CINEMA_SEATS.map((seat) => (
        <CinemaSeatModel key={seat.id} def={seat} />
      ))}
      <CeilingProjectorModel poweredOn={projectorPoweredOn} dimmed={cinemaDimmed} />
      <CinemaDimmerSwitchModel dimmed={cinemaDimmed} />

      {/* Warm cinema ambient fill that dims in Movie Mode */}
      <pointLight
        position={[-13, 2.7, -2]}
        color={cinemaDimmed ? '#fbbf24' : '#ffe4b5'}
        intensity={cinemaDimmed ? 0.35 : 1.5}
        distance={9}
        decay={2}
      />

      {/* Relocated Office Whiteboard on Main Open Office South wall */}
      <ConferenceWhiteboardModel whiteboardCanvas={whiteboardCanvas} />

      {/* Enlarged 16:9 Cinema Widescreen with pleated red velvet curtains on West wall */}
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
        {/* Dark matte proscenium screen bezel */}
        <mesh position={[-0.02, 0, 0]} castShadow receiveShadow>
          <SoftBoxGeometry args={[tx, ty + 0.18, tz + 0.18]} />
          <ToonMaterial color="#110e1b" />
        </mesh>
        {/* Subtle gold inner molding */}
        <mesh position={[0.0, 0, 0]}>
          <SoftBoxGeometry args={[tx, ty + 0.06, tz + 0.06]} />
          <ToonMaterial color="#b45309" />
        </mesh>

        {/* Draped red velvet theater curtains */}
        <CinemaCurtainsModel screenHeight={ty} screenWidth={tz} />

        {/* Illuminated cinema projection surface facing +X */}
        <mesh position={[tx / 2 + 0.005, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[tz, ty]} />
          <ToonMaterial
            color={projectorPoweredOn ? '#0f172a' : '#18181b'}
            emissive={projectorPoweredOn ? '#1e293b' : '#000000'}
            emissiveIntensity={projectorPoweredOn ? (cinemaDimmed ? 0.45 : 0.25) : 0}
            outline={false}
          />
        </mesh>

        {/* Interactive Drei <Html transform> YouTube Cinema Surface */}
        {projectorPoweredOn && (
          <Html
            transform
            position={[tx / 2 + 0.025, 0, 0]}
            rotation={[0, Math.PI / 2, 0]}
            distanceFactor={3.33}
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
                currentVideo={currentVideo}
                searchQuery={searchQuery}
                searchResults={searchResults}
                searchLoading={searchLoading}
                cinemaDimmed={cinemaDimmed}
                onSearch={onSearch}
                onSelectVideo={onSelectVideo}
                onStopVideo={onStopVideo}
                onOpenRemote={onOpenRemote}
                onToggleDimmer={onToggleDimmer}
              />
            </div>
          </Html>
        )}
      </group>
    </group>
  );
}
