/**
 * First-person interaction logic (P11). Pure math/data - no three.js or React imports so it is
 * unit-testable in node. Targeting combines a camera-center ray with a proximity limit
 * (INTERACTION_RANGE) and line-of-sight occlusion against furniture and room walls.
 * The registry only maps interactables to panel requests; it never owns business logic.
 */
import {
  BREAKROOM_ARCADE_MACHINES,
  BREAKROOM_COFFEE,
  BREAKROOM_TV,
  BREAKROOM_VENDING_MACHINE,
  BREAKROOM_WATER_COOLER,
  CINEMA_DIMMER_SWITCH,
  CINEMA_SEATS,
  CONFERENCE_WHITEBOARD,
  DESK_DIMENSIONS,
  DOORWAYS,
  INTERACTION_RANGE,
  OFFICE_SPEAKER_SWITCH,
  PERSONAL_BASKETBALL,
  PERSONAL_BASKETBALL_HOOP,
  PERSONAL_CHAIR,
  PERSONAL_DND_SIGN,
  PERSONAL_FIDGET_CRADLE,
  PERSONAL_FIDGET_DUCK,
  PERSONAL_FIDGET_LAVA,
  PERSONAL_FLOOR_LAMP,
  PERSONAL_MONITOR,
  PERSONAL_VINYL_CONSOLE,
  PLANTERS,
  PLAYER,
  PROJECTOR_SCREEN,
  RGB_LIGHT_SWITCH,
  ROOM,
  TASK_BOARD,
  WORKSHOP_CRAFT_BENCH,
  WORKSHOP_HIRING_BOARD,
  WORKSHOP_TROPHY_CASE,
  WORKSHOP_WARDROBE_STAGE,
  WORKSTATIONS,
  isPointInAnyRoom
} from './worldConfig.js';
import type { Vec3, Workstation } from './worldConfig.js';

export type InteractableType =
  | 'computer'
  | 'creature'
  | 'task_board'
  | 'desk'
  | 'workshop-wardrobe'
  | 'workshop-trophy-case'
  | 'workshop-craft-bench'
  | 'workshop-hiring-board'
  | 'projector-screen'
  | 'breakroom-coffee'
  | 'breakroom-vending'
  | 'breakroom-tv'
  | 'breakroom-arcade'
  | 'conference-whiteboard'
  | 'conference-speakerphone'
  | 'cinema-dimmer'
  | 'cinema-seat'
  | 'rgb-switch'
  | 'speaker-switch'
  | 'room-door'
  | 'personal-chair'
  | 'personal-monitor'
  | 'personal-vinyl'
  | 'personal-hoop'
  | 'personal-basketball'
  | 'personal-fidget-cradle'
  | 'personal-fidget-lava'
  | 'personal-fidget-duck'
  | 'personal-floor-lamp'
  | 'personal-dnd-sign';

/** Oriented box. `rotY` is a rotation about Y in radians (three.js convention). */
export interface Obb {
  center: Vec3;
  half: Vec3;
  rotY: number;
}

export interface Interactable {
  id: string;
  type: InteractableType;
  deskId: string | null;
  agentId: string | null;
  box: Obb;
  /** Occluder that must be ignored when testing line of sight to this interactable. */
  ignoreOccluderId: string | null;
  /** Optional per-object interaction range override (m), e.g. 3.0m for Breakroom TV. */
  interactionRadius?: number;
}

export interface Occluder {
  id: string;
  box: Obb;
}

export interface TargetHit {
  interactable: Interactable;
  distance: number;
}

/** Small padding so tiny objects remain easy to aim at. */
const AIM_PAD = 0.05;
/** Slack when comparing occluder entry distance against the target distance. */
const OCCLUSION_EPS = 0.03;
/** Tolerance for treating a point on a wall surface as inside the room. */
const WALL_TOL = 0.2;

export function deskLocalToWorld(ws: Workstation, local: Vec3): Vec3 {
  const rot = (ws.rotationDeg * Math.PI) / 180;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return [
    ws.position[0] + local[0] * c + local[2] * s,
    ws.position[1] + local[1],
    ws.position[2] - local[0] * s + local[2] * c
  ];
}

/** Ray vs oriented box. Returns the entry distance (0 if the origin is inside) or null. */
export function rayObb(origin: Vec3, dir: Vec3, box: Obb, pad = 0): number | null {
  const c = Math.cos(box.rotY);
  const s = Math.sin(box.rotY);
  const dx = origin[0] - box.center[0];
  const dy = origin[1] - box.center[1];
  const dz = origin[2] - box.center[2];
  const o = [dx * c - dz * s, dy, dx * s + dz * c];
  const d = [dir[0] * c - dir[2] * s, dir[1], dir[0] * s + dir[2] * c];
  let tMin = 0;
  let tMax = Number.POSITIVE_INFINITY;
  for (let i = 0; i < 3; i++) {
    const h = box.half[i] + pad;
    const oi = o[i] as number;
    const di = d[i] as number;
    if (Math.abs(di) < 1e-9) {
      if (oi < -h || oi > h) return null;
    } else {
      let t1 = (-h - oi) / di;
      let t2 = (h - oi) / di;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }
  }
  return tMin;
}

export function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]);
  return len === 0 ? [0, 0, -1] : [v[0] / len, v[1] / len, v[2] / len];
}

/** True when the point is inside any room interior (or doorway), allowing wall-surface tolerance. */
export function insideRoom(p: Vec3): boolean {
  return (
    isPointInAnyRoom(p[0], p[2], WALL_TOL) &&
    p[1] >= -WALL_TOL &&
    p[1] <= ROOM.wallHeight + WALL_TOL
  );
}

/** Furniture that blocks line of sight: desks and planters. Walls are handled by `insideRoom`. */
export function buildOccluders(workstations: readonly Workstation[] = WORKSTATIONS): Occluder[] {
  const { width: w, depth: d, height: h } = DESK_DIMENSIONS;
  const occluders: Occluder[] = workstations.map((ws) => ({
    id: ws.deskId,
    box: {
      center: deskLocalToWorld(ws, [0, h / 2, 0]),
      half: [w / 2, h / 2, d / 2],
      rotY: (ws.rotationDeg * Math.PI) / 180
    }
  }));
  for (const p of PLANTERS) {
    occluders.push({
      id: p.id,
      box: {
        center: [p.position[0], 0.8, p.position[2]],
        half: [p.radius, 0.8, p.radius],
        rotY: 0
      }
    });
  }
  for (const prop of [WORKSHOP_WARDROBE_STAGE, WORKSHOP_TROPHY_CASE, WORKSHOP_CRAFT_BENCH]) {
    occluders.push({
      id: prop.id,
      box: {
        center: [prop.position[0], prop.size[1] / 2, prop.position[2]],
        half: [prop.size[0] / 2, prop.size[1] / 2, prop.size[2] / 2],
        rotY: 0
      }
    });
  }
  occluders.push({
    id: BREAKROOM_COFFEE.id,
    box: {
      center: [
        BREAKROOM_COFFEE.position[0],
        BREAKROOM_COFFEE.size[1] / 2,
        BREAKROOM_COFFEE.position[2]
      ],
      half: [
        BREAKROOM_COFFEE.size[0] / 2,
        BREAKROOM_COFFEE.size[1] / 2,
        BREAKROOM_COFFEE.size[2] / 2
      ],
      rotY: 0
    }
  });
  occluders.push({
    id: BREAKROOM_WATER_COOLER.id,
    box: {
      center: [
        BREAKROOM_WATER_COOLER.position[0],
        BREAKROOM_WATER_COOLER.size[1] / 2,
        BREAKROOM_WATER_COOLER.position[2]
      ],
      half: [
        BREAKROOM_WATER_COOLER.size[0] / 2,
        BREAKROOM_WATER_COOLER.size[1] / 2,
        BREAKROOM_WATER_COOLER.size[2] / 2
      ],
      rotY: 0
    }
  });
  for (const arcade of BREAKROOM_ARCADE_MACHINES) {
    occluders.push({
      id: arcade.id,
      box: {
        center: [arcade.position[0], arcade.size[1] / 2, arcade.position[2]],
        half: [arcade.size[0] / 2, arcade.size[1] / 2, arcade.size[2] / 2],
        rotY: arcade.rotationY
      }
    });
  }
  return occluders;
}

/**
 * Interactables for the office. `agentByDesk` maps deskId -> agentId for creatures
 * currently seated at a workstation (backend-confirmed assignment).
 */
export function buildInteractables(
  agentByDesk: ReadonlyMap<string, string>,
  workstations: readonly Workstation[] = WORKSTATIONS,
  creaturePositions?: ReadonlyMap<string, Vec3>,
  basketballPos: Vec3 | null = PERSONAL_BASKETBALL.spawnPosition
): Interactable[] {
  const { width: w, depth: d, height: h } = DESK_DIMENSIONS;
  const list: Interactable[] = [];
  for (const ws of workstations) {
    const rotY = (ws.rotationDeg * Math.PI) / 180;
    const agentId = agentByDesk.get(ws.deskId) ?? null;
    list.push({
      id: `computer:${ws.deskId}`,
      type: 'computer',
      deskId: ws.deskId,
      agentId,
      box: { center: deskLocalToWorld(ws, [0, h + 0.31, -0.05]), half: [0.4, 0.32, 0.12], rotY },
      ignoreOccluderId: null
    });
    list.push({
      id: `desk:${ws.deskId}`,
      type: 'desk',
      deskId: ws.deskId,
      agentId,
      box: { center: deskLocalToWorld(ws, [0, h / 2, 0]), half: [w / 2, h / 2, d / 2], rotY },
      ignoreOccluderId: ws.deskId
    });
    if (agentId) {
      const livePos = creaturePositions?.get(agentId) ?? creaturePositions?.get(ws.deskId);
      const creatureCenter: Vec3 = livePos
        ? [livePos[0], livePos[1] + 0.95, livePos[2]]
        : deskLocalToWorld(ws, [0, 0.95, -0.9]);
      list.push({
        id: `creature:${ws.deskId}`,
        type: 'creature',
        deskId: ws.deskId,
        agentId,
        box: { center: creatureCenter, half: [0.3, 0.5, 0.3], rotY },
        ignoreOccluderId: null
      });
    }
  }
  list.push({
    id: `task_board:${TASK_BOARD.id}`,
    type: 'task_board',
    deskId: null,
    agentId: null,
    box: {
      center: TASK_BOARD.position,
      half: [TASK_BOARD.size[0] / 2, TASK_BOARD.size[1] / 2, TASK_BOARD.size[2] / 2],
      rotY: 0
    },
    ignoreOccluderId: null,
    interactionRadius: 7.5
  });
  list.push({
    id: WORKSHOP_WARDROBE_STAGE.id,
    type: 'workshop-wardrobe',
    deskId: null,
    agentId: null,
    box: {
      center: [
        WORKSHOP_WARDROBE_STAGE.position[0],
        WORKSHOP_WARDROBE_STAGE.size[1] / 2,
        WORKSHOP_WARDROBE_STAGE.position[2]
      ],
      half: [
        WORKSHOP_WARDROBE_STAGE.size[0] / 2,
        WORKSHOP_WARDROBE_STAGE.size[1] / 2,
        WORKSHOP_WARDROBE_STAGE.size[2] / 2
      ],
      rotY: 0
    },
    ignoreOccluderId: WORKSHOP_WARDROBE_STAGE.id,
    interactionRadius: WORKSHOP_WARDROBE_STAGE.interactionRadius
  });
  list.push({
    id: WORKSHOP_TROPHY_CASE.id,
    type: 'workshop-trophy-case',
    deskId: null,
    agentId: null,
    box: {
      center: [
        WORKSHOP_TROPHY_CASE.position[0],
        WORKSHOP_TROPHY_CASE.size[1] / 2,
        WORKSHOP_TROPHY_CASE.position[2]
      ],
      half: [
        WORKSHOP_TROPHY_CASE.size[0] / 2,
        WORKSHOP_TROPHY_CASE.size[1] / 2,
        WORKSHOP_TROPHY_CASE.size[2] / 2
      ],
      rotY: 0
    },
    ignoreOccluderId: WORKSHOP_TROPHY_CASE.id,
    interactionRadius: WORKSHOP_TROPHY_CASE.interactionRadius
  });
  list.push({
    id: WORKSHOP_CRAFT_BENCH.id,
    type: 'workshop-craft-bench',
    deskId: null,
    agentId: null,
    box: {
      center: [
        WORKSHOP_CRAFT_BENCH.position[0],
        WORKSHOP_CRAFT_BENCH.size[1] / 2,
        WORKSHOP_CRAFT_BENCH.position[2]
      ],
      half: [
        WORKSHOP_CRAFT_BENCH.size[0] / 2,
        WORKSHOP_CRAFT_BENCH.size[1] / 2,
        WORKSHOP_CRAFT_BENCH.size[2] / 2
      ],
      rotY: 0
    },
    ignoreOccluderId: WORKSHOP_CRAFT_BENCH.id,
    interactionRadius: WORKSHOP_CRAFT_BENCH.interactionRadius
  });
  list.push({
    id: WORKSHOP_HIRING_BOARD.id,
    type: 'workshop-hiring-board',
    deskId: null,
    agentId: null,
    box: {
      center: WORKSHOP_HIRING_BOARD.position,
      half: [
        WORKSHOP_HIRING_BOARD.size[0] / 2,
        WORKSHOP_HIRING_BOARD.size[1] / 2,
        WORKSHOP_HIRING_BOARD.size[2] / 2
      ],
      rotY: 0
    },
    ignoreOccluderId: null,
    interactionRadius: WORKSHOP_HIRING_BOARD.interactionRadius
  });
  list.push({
    id: PROJECTOR_SCREEN.id,
    type: 'projector-screen',
    deskId: null,
    agentId: null,
    box: {
      center: PROJECTOR_SCREEN.position,
      half: [
        PROJECTOR_SCREEN.size[0] / 2,
        PROJECTOR_SCREEN.size[1] / 2,
        PROJECTOR_SCREEN.size[2] / 2
      ],
      rotY: 0
    },
    ignoreOccluderId: null,
    interactionRadius: 7.5
  });
  list.push({
    id: BREAKROOM_COFFEE.id,
    type: 'breakroom-coffee',
    deskId: null,
    agentId: null,
    box: {
      center: [
        BREAKROOM_COFFEE.position[0],
        BREAKROOM_COFFEE.size[1] / 2,
        BREAKROOM_COFFEE.position[2]
      ],
      half: [
        BREAKROOM_COFFEE.size[0] / 2,
        BREAKROOM_COFFEE.size[1] / 2,
        BREAKROOM_COFFEE.size[2] / 2
      ],
      rotY: 0
    },
    ignoreOccluderId: BREAKROOM_COFFEE.id
  });
  list.push({
    id: BREAKROOM_VENDING_MACHINE.id,
    type: 'breakroom-vending',
    deskId: null,
    agentId: null,
    box: {
      center: [
        BREAKROOM_VENDING_MACHINE.position[0],
        BREAKROOM_VENDING_MACHINE.size[1] / 2,
        BREAKROOM_VENDING_MACHINE.position[2]
      ],
      half: [
        BREAKROOM_VENDING_MACHINE.size[0] / 2,
        BREAKROOM_VENDING_MACHINE.size[1] / 2,
        BREAKROOM_VENDING_MACHINE.size[2] / 2
      ],
      rotY: 0
    },
    ignoreOccluderId: BREAKROOM_VENDING_MACHINE.id,
    interactionRadius: BREAKROOM_VENDING_MACHINE.interactionRadius
  });
  list.push({
    id: CINEMA_DIMMER_SWITCH.id,
    type: 'cinema-dimmer',
    deskId: null,
    agentId: null,
    box: {
      center: CINEMA_DIMMER_SWITCH.position,
      half: [
        CINEMA_DIMMER_SWITCH.size[0] / 2,
        CINEMA_DIMMER_SWITCH.size[1] / 2,
        CINEMA_DIMMER_SWITCH.size[2] / 2
      ],
      rotY: 0
    },
    ignoreOccluderId: null,
    interactionRadius: CINEMA_DIMMER_SWITCH.interactionRadius
  });
  for (const seat of CINEMA_SEATS) {
    list.push({
      id: seat.id,
      type: 'cinema-seat',
      deskId: null,
      agentId: null,
      box: {
        center: [seat.position[0], seat.position[1] + seat.size[1] / 2, seat.position[2]],
        half: [seat.size[0] / 2, seat.size[1] / 2, seat.size[2] / 2],
        rotY: (seat.rotationDeg * Math.PI) / 180
      },
      ignoreOccluderId: null,
      interactionRadius: seat.interactionRadius
    });
  }
  list.push({
    id: BREAKROOM_TV.id,
    type: 'breakroom-tv',
    deskId: null,
    agentId: null,
    box: {
      center: BREAKROOM_TV.position,
      half: [
        BREAKROOM_TV.size[0] / 2,
        BREAKROOM_TV.size[1] / 2,
        BREAKROOM_TV.size[2] / 2
      ],
      rotY: BREAKROOM_TV.rotation[1]
    },
    ignoreOccluderId: null,
    interactionRadius: BREAKROOM_TV.interactionRadius
  });
  list.push({
    id: CONFERENCE_WHITEBOARD.id,
    type: 'conference-whiteboard',
    deskId: null,
    agentId: null,
    box: {
      center: CONFERENCE_WHITEBOARD.position,
      half: [
        CONFERENCE_WHITEBOARD.size[0] / 2,
        CONFERENCE_WHITEBOARD.size[1] / 2,
        CONFERENCE_WHITEBOARD.size[2] / 2
      ],
      rotY: CONFERENCE_WHITEBOARD.rotation[1]
    },
    ignoreOccluderId: null,
    interactionRadius: CONFERENCE_WHITEBOARD.interactionRadius
  });
  for (const arcade of BREAKROOM_ARCADE_MACHINES) {
    list.push({
      id: arcade.id,
      type: 'breakroom-arcade',
      deskId: null,
      agentId: null,
      box: {
        center: [arcade.position[0], arcade.size[1] / 2, arcade.position[2]],
        half: [arcade.size[0] / 2, arcade.size[1] / 2, arcade.size[2] / 2],
        rotY: arcade.rotationY
      },
      ignoreOccluderId: arcade.id,
      interactionRadius: arcade.interactionRadius
    });
  }
  list.push({
    id: RGB_LIGHT_SWITCH.id,
    type: 'rgb-switch',
    deskId: null,
    agentId: null,
    box: {
      center: RGB_LIGHT_SWITCH.position,
      half: [
        RGB_LIGHT_SWITCH.size[0] / 2,
        RGB_LIGHT_SWITCH.size[1] / 2,
        RGB_LIGHT_SWITCH.size[2] / 2
      ],
      rotY: 0
    },
    ignoreOccluderId: null,
    interactionRadius: RGB_LIGHT_SWITCH.interactionRadius
  });
  list.push({
    id: OFFICE_SPEAKER_SWITCH.id,
    type: 'speaker-switch',
    deskId: null,
    agentId: null,
    box: {
      center: OFFICE_SPEAKER_SWITCH.position,
      half: [
        OFFICE_SPEAKER_SWITCH.size[0] / 2,
        OFFICE_SPEAKER_SWITCH.size[1] / 2,
        OFFICE_SPEAKER_SWITCH.size[2] / 2
      ],
      rotY: 0
    },
    ignoreOccluderId: null,
    interactionRadius: OFFICE_SPEAKER_SWITCH.interactionRadius
  });
  for (const doorway of DOORWAYS) {
    const [dx, , dz] = doorway.position;
    const isEastWest = doorway.rotationDeg === 90 || doorway.rotationDeg === 270;
    const offsetX = isEastWest ? (dx < 0 ? -0.5 : 0.5) : 0;
    const offsetZ = !isEastWest ? (dz < 0 ? -0.5 : 0.5) : 0;
    list.push({
      id: doorway.id,
      type: 'room-door',
      deskId: null,
      agentId: null,
      box: {
        center: [dx + offsetX, doorway.height / 2, dz + offsetZ],
        half: [doorway.width / 2, doorway.height / 2, 0.12],
        rotY: (doorway.rotationDeg * Math.PI) / 180
      },
      ignoreOccluderId: null,
      interactionRadius: 2.8
    });
  }
  // Personal Office interactables
  list.push(
    {
      id: PERSONAL_CHAIR.id,
      type: 'personal-chair',
      deskId: null,
      agentId: null,
      box: {
        center: [
          PERSONAL_CHAIR.position[0],
          PERSONAL_CHAIR.size[1] / 2,
          PERSONAL_CHAIR.position[2]
        ],
        half: [
          PERSONAL_CHAIR.size[0] / 2,
          PERSONAL_CHAIR.size[1] / 2,
          PERSONAL_CHAIR.size[2] / 2
        ],
        rotY: 0
      },
      ignoreOccluderId: null,
      interactionRadius: PERSONAL_CHAIR.interactionRadius
    },
    {
      id: PERSONAL_MONITOR.id,
      type: 'personal-monitor',
      deskId: null,
      agentId: null,
      box: {
        center: PERSONAL_MONITOR.position,
        half: [
          PERSONAL_MONITOR.size[0] / 2,
          PERSONAL_MONITOR.size[1] / 2,
          PERSONAL_MONITOR.size[2] / 2
        ],
        rotY: 0
      },
      ignoreOccluderId: null,
      interactionRadius: PERSONAL_MONITOR.interactionRadius
    },
    {
      id: PERSONAL_VINYL_CONSOLE.id,
      type: 'personal-vinyl',
      deskId: null,
      agentId: null,
      box: {
        center: [
          PERSONAL_VINYL_CONSOLE.position[0],
          PERSONAL_VINYL_CONSOLE.size[1] / 2,
          PERSONAL_VINYL_CONSOLE.position[2]
        ],
        half: [
          PERSONAL_VINYL_CONSOLE.size[0] / 2,
          PERSONAL_VINYL_CONSOLE.size[1] / 2,
          PERSONAL_VINYL_CONSOLE.size[2] / 2
        ],
        rotY: 0
      },
      ignoreOccluderId: null,
      interactionRadius: PERSONAL_VINYL_CONSOLE.interactionRadius
    },
    {
      id: PERSONAL_BASKETBALL_HOOP.id,
      type: 'personal-hoop',
      deskId: null,
      agentId: null,
      box: {
        center: PERSONAL_BASKETBALL_HOOP.position,
        half: [
          PERSONAL_BASKETBALL_HOOP.size[0] / 2,
          PERSONAL_BASKETBALL_HOOP.size[1] / 2,
          PERSONAL_BASKETBALL_HOOP.size[2] / 2
        ],
        rotY: 0
      },
      ignoreOccluderId: null,
      interactionRadius: PERSONAL_BASKETBALL_HOOP.interactionRadius
    },
    {
      id: PERSONAL_FIDGET_CRADLE.id,
      type: 'personal-fidget-cradle',
      deskId: null,
      agentId: null,
      box: {
        center: [
          PERSONAL_FIDGET_CRADLE.position[0],
          PERSONAL_FIDGET_CRADLE.position[1] + PERSONAL_FIDGET_CRADLE.size[1] / 2,
          PERSONAL_FIDGET_CRADLE.position[2]
        ],
        half: [
          PERSONAL_FIDGET_CRADLE.size[0] / 2,
          PERSONAL_FIDGET_CRADLE.size[1] / 2,
          PERSONAL_FIDGET_CRADLE.size[2] / 2
        ],
        rotY: 0
      },
      ignoreOccluderId: null,
      interactionRadius: PERSONAL_FIDGET_CRADLE.interactionRadius
    },
    {
      id: PERSONAL_FIDGET_LAVA.id,
      type: 'personal-fidget-lava',
      deskId: null,
      agentId: null,
      box: {
        center: [
          PERSONAL_FIDGET_LAVA.position[0],
          PERSONAL_FIDGET_LAVA.position[1] + PERSONAL_FIDGET_LAVA.size[1] / 2,
          PERSONAL_FIDGET_LAVA.position[2]
        ],
        half: [
          PERSONAL_FIDGET_LAVA.size[0] / 2,
          PERSONAL_FIDGET_LAVA.size[1] / 2,
          PERSONAL_FIDGET_LAVA.size[2] / 2
        ],
        rotY: 0
      },
      ignoreOccluderId: null,
      interactionRadius: PERSONAL_FIDGET_LAVA.interactionRadius
    },
    {
      id: PERSONAL_FIDGET_DUCK.id,
      type: 'personal-fidget-duck',
      deskId: null,
      agentId: null,
      box: {
        center: [
          PERSONAL_FIDGET_DUCK.position[0],
          PERSONAL_FIDGET_DUCK.position[1] + PERSONAL_FIDGET_DUCK.size[1] / 2,
          PERSONAL_FIDGET_DUCK.position[2]
        ],
        half: [
          PERSONAL_FIDGET_DUCK.size[0] / 2,
          PERSONAL_FIDGET_DUCK.size[1] / 2,
          PERSONAL_FIDGET_DUCK.size[2] / 2
        ],
        rotY: 0
      },
      ignoreOccluderId: null,
      interactionRadius: PERSONAL_FIDGET_DUCK.interactionRadius
    },
    {
      id: PERSONAL_FLOOR_LAMP.id,
      type: 'personal-floor-lamp',
      deskId: null,
      agentId: null,
      box: {
        center: [
          PERSONAL_FLOOR_LAMP.position[0],
          PERSONAL_FLOOR_LAMP.size[1] / 2,
          PERSONAL_FLOOR_LAMP.position[2]
        ],
        half: [
          PERSONAL_FLOOR_LAMP.size[0] / 2,
          PERSONAL_FLOOR_LAMP.size[1] / 2,
          PERSONAL_FLOOR_LAMP.size[2] / 2
        ],
        rotY: 0
      },
      ignoreOccluderId: null,
      interactionRadius: PERSONAL_FLOOR_LAMP.interactionRadius
    },
    {
      id: PERSONAL_DND_SIGN.id,
      type: 'personal-dnd-sign',
      deskId: null,
      agentId: null,
      box: {
        center: PERSONAL_DND_SIGN.position,
        half: [
          PERSONAL_DND_SIGN.size[0] / 2,
          PERSONAL_DND_SIGN.size[1] / 2,
          PERSONAL_DND_SIGN.size[2] / 2
        ],
        rotY: 0
      },
      ignoreOccluderId: null,
      interactionRadius: PERSONAL_DND_SIGN.interactionRadius
    }
  );
  if (basketballPos !== null) {
    const r = PERSONAL_BASKETBALL.radius + 0.08;
    list.push({
      id: PERSONAL_BASKETBALL.id,
      type: 'personal-basketball',
      deskId: null,
      agentId: null,
      box: {
        center: basketballPos,
        half: [r, r, r],
        rotY: 0
      },
      ignoreOccluderId: null,
      interactionRadius: PERSONAL_BASKETBALL.interactionRadius
    });
  }
  return list;
}

/** True when any occluder lies strictly between `from` and `to`. */
export function segmentBlocked(
  from: Vec3,
  to: Vec3,
  occluders: readonly Occluder[],
  ignoreId: string | null = null
): boolean {
  const dist = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  if (dist < 1e-6) return false;
  const dir = normalize([to[0] - from[0], to[1] - from[1], to[2] - from[2]]);
  for (const occ of occluders) {
    if (occ.id === ignoreId) continue;
    const t = rayObb(from, dir, occ.box);
    if (t !== null && t < dist - OCCLUSION_EPS) return true;
  }
  return false;
}

/**
 * Picks the nearest interactable hit by the camera-center ray that is within `range`
 * (or the interactable's own `interactionRadius` when default `INTERACTION_RANGE` is used),
 * inside the room and not occluded by furniture.
 */
export function findTarget(
  origin: Vec3,
  direction: Vec3,
  interactables: readonly Interactable[],
  occluders: readonly Occluder[],
  range = INTERACTION_RANGE
): TargetHit | null {
  const dir = normalize(direction);
  let best: TargetHit | null = null;
  for (const it of interactables) {
    const maxDist =
      range === INTERACTION_RANGE && it.interactionRadius !== undefined
        ? it.interactionRadius
        : range;
    const t = rayObb(origin, dir, it.box, AIM_PAD);
    if (t === null || t > maxDist) continue;
    if (best && t >= best.distance) continue;
    const hitPoint: Vec3 = [origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t];
    if (!insideRoom(hitPoint)) continue;
    if (segmentBlocked(origin, hitPoint, occluders, it.ignoreOccluderId)) continue;
    best = { interactable: it, distance: t };
  }
  return best;
}

/**
 * Checks whether an interactable is targetable from `origin` within its interaction radius.
 * Accepts either a ray `direction` vector or an interactable `id` (e.g. `'tv-breakroom-1'`).
 */
export function isInteractable(
  origin: Vec3,
  directionOrId: Vec3 | string = BREAKROOM_TV.id,
  interactables: readonly Interactable[] = buildInteractables(new Map()),
  occluders: readonly Occluder[] = buildOccluders(),
  expectedId?: string
): boolean {
  const eyeOrigin: Vec3 =
    origin[1] <= 0.1 ? [origin[0], PLAYER.eyeHeight, origin[2]] : origin;

  if (typeof directionOrId === 'string') {
    const targetIt = interactables.find((it) => it.id === directionOrId);
    if (!targetIt) return false;
    const dir: Vec3 = [
      targetIt.box.center[0] - eyeOrigin[0],
      targetIt.box.center[1] - eyeOrigin[1],
      targetIt.box.center[2] - eyeOrigin[2]
    ];
    const hit = findTarget(eyeOrigin, dir, interactables, occluders);
    return hit !== null && hit.interactable.id === directionOrId;
  }

  const hit = findTarget(eyeOrigin, directionOrId, interactables, occluders);
  if (!hit) return false;
  return expectedId ? hit.interactable.id === expectedId : true;
}

/* ---------------- Registry: interactable type -> panel request ---------------- */

export type InteractionPanelKind =
  | 'terminal'
  | 'agent_details'
  | 'task_board'
  | 'desk_info'
  | 'desk_decorator'
  | 'workshop_wardrobe'
  | 'workshop_trophy_case'
  | 'workshop_craft_bench'
  | 'workshop_hiring_board'
  | 'projector_cycle'
  | 'coffee_brew'
  | 'vending_dispense'
  | 'tv_channel'
  | 'arcade_game'
  | 'conference_whiteboard'
  | 'speakerphone_toggle'
  | 'cinema_dimmer_toggle'
  | 'cinema_sit_toggle'
  | 'rgb_toggle'
  | 'speaker_toggle'
  | 'room_door_toggle'
  | 'personal_sit_toggle'
  | 'personal_monitor_os'
  | 'personal_vinyl_cycle'
  | 'personal_hoop_shoot'
  | 'personal_basketball_pickup'
  | 'personal_fidget_cradle'
  | 'personal_fidget_lava'
  | 'personal_fidget_duck'
  | 'personal_floor_lamp_toggle'
  | 'personal_dnd_toggle';

export interface InteractionRequest {
  kind: InteractionPanelKind;
  interactableId: string;
  deskId: string | null;
  agentId: string | null;
}

export interface InteractionContext {
  agentName?: string | null;
  tvPoweredOn?: boolean;
  rgbLightsOn?: boolean;
  officeSpeakersEnabled?: boolean;
  projectorPoweredOn?: boolean;
  cinemaDimmed?: boolean;
  /** ID of the Cinema Room seat the player is currently sitting in, if any. */
  activeCinemaSeatId?: string | null;
  /** Optional map of room door ID -> current open state for contextual open/close prompts. */
  roomDoorOpenStates?: Readonly<Record<string, boolean>>;
  /** ID of the targeted interactable (used by per-door prompts). */
  interactableId?: string;
  /** Personal Office dynamic prompt context. */
  personalSeated?: boolean;
  personalVinylTrack?: string | null;
  personalLavaOn?: boolean;
  personalFloorLampOn?: boolean;
  personalDndOn?: boolean;
}

interface RegistryEntry {
  prompt: (ctx: InteractionContext) => string;
  panel: (it: Interactable) => InteractionPanelKind;
}

/** Central registry. Entries only choose a prompt and which shared panel to open. */
export const INTERACTION_REGISTRY: Record<InteractableType, RegistryEntry> = {
  computer: {
    prompt: ({ agentName }) => (agentName ? `Inspect ${agentName}'s Computer` : 'Inspect Computer'),
    // A computer without a seated creature has no terminal to attach to.
    panel: (it) => (it.agentId ? 'terminal' : 'desk_info')
  },
  creature: {
    prompt: ({ agentName }) => (agentName ? `Talk to ${agentName}` : 'Talk to Creature'),
    panel: (it) => (it.agentId ? 'agent_details' : 'desk_info')
  },
  task_board: {
    prompt: () => 'Open Task Board',
    panel: () => 'task_board'
  },
  desk: {
    prompt: () => 'Inspect Desk',
    panel: () => 'desk_info'
  },
  'workshop-wardrobe': {
    prompt: () => 'Open Creature Wardrobe Stage',
    panel: () => 'workshop_wardrobe'
  },
  'workshop-trophy-case': {
    prompt: () => 'Inspect Trophy & Milestone Gallery',
    panel: () => 'workshop_trophy_case'
  },
  'workshop-craft-bench': {
    prompt: () => 'Customize Office Desk Decor',
    panel: () => 'workshop_craft_bench'
  },
  'workshop-hiring-board': {
    prompt: () => 'Open Creature Hiring Board',
    panel: () => 'workshop_hiring_board'
  },
  'projector-screen': {
    prompt: () => 'Open YouTube Cinema Remote',
    panel: () => 'projector_cycle'
  },
  'breakroom-coffee': {
    prompt: () => 'Brew Espresso (+20% Speed Buff)',
    panel: () => 'coffee_brew'
  },
  'breakroom-vending': {
    prompt: () => 'Get Snack / Drink (+15% Sugar Rush)',
    panel: () => 'vending_dispense'
  },
  'breakroom-tv': {
    prompt: ({ tvPoweredOn }) => (tvPoweredOn === false ? 'Turn On TV' : 'Change TV Channel'),
    panel: () => 'tv_channel'
  },
  'breakroom-arcade': {
    prompt: () => 'Play Arcade Machine',
    panel: () => 'arcade_game'
  },
  'conference-whiteboard': {
    prompt: () => 'Draw on Whiteboard',
    panel: () => 'conference_whiteboard'
  },
  'conference-speakerphone': {
    prompt: ({ projectorPoweredOn }) =>
      projectorPoweredOn === false ? 'Turn Projector On' : 'Turn Projector Off',
    panel: () => 'speakerphone_toggle'
  },
  'cinema-dimmer': {
    prompt: ({ cinemaDimmed }) =>
      cinemaDimmed
        ? 'Cinema Lights: Movie Mode (Switch to Intermission)'
        : 'Cinema Lights: Intermission (Dim for Movie Mode)',
    panel: () => 'cinema_dimmer_toggle'
  },
  'cinema-seat': {
    prompt: ({ activeCinemaSeatId, interactableId }) => {
      if (activeCinemaSeatId && activeCinemaSeatId === interactableId) {
        return 'Stand Up from Cinema Seat [Space]';
      }
      const seat = CINEMA_SEATS.find((s) => s.id === interactableId);
      return seat ? `Sit in Cinema Seat (Row ${seat.row})` : 'Sit in Cinema Seat';
    },
    panel: () => 'cinema_sit_toggle'
  },
  'rgb-switch': {
    prompt: ({ rgbLightsOn }) => (rgbLightsOn === false ? 'Turn On RGB Lights' : 'Turn Off RGB Lights'),
    panel: () => 'rgb_toggle'
  },
  'speaker-switch': {
    prompt: ({ officeSpeakersEnabled }) =>
      officeSpeakersEnabled === false ? 'Unmute Office Speakers' : 'Mute Office Speakers',
    panel: () => 'speaker_toggle'
  },
  'room-door': {
    prompt: ({ interactableId, roomDoorOpenStates }) => {
      const label =
        interactableId === 'door-conference'
          ? 'Cinema Room Door'
          : interactableId === 'door-workshop'
            ? 'Creature Workshop Door'
            : interactableId === 'door-breakroom'
              ? 'Breakroom Door'
              : interactableId === 'door-patio'
                ? 'Patio Glass Door'
                : interactableId === 'door-personal'
                  ? 'Personal Office Door'
                  : 'Room Door';
      const isOpen = interactableId ? Boolean(roomDoorOpenStates?.[interactableId]) : false;
      return isOpen ? `Close ${label}` : `Open ${label}`;
    },
    panel: () => 'room_door_toggle'
  },
  'personal-chair': {
    prompt: ({ personalSeated }) =>
      personalSeated ? 'Stand Up from Desk [Space]' : 'Sit at Personal Desk',
    panel: () => 'personal_sit_toggle'
  },
  'personal-monitor': {
    prompt: () => 'Use Personal Monitor OS',
    panel: () => 'personal_monitor_os'
  },
  'personal-vinyl': {
    prompt: ({ personalVinylTrack }) =>
      personalVinylTrack ? `Vinyl: ${personalVinylTrack} (Next Track)` : 'Play Vinyl Turntable',
    panel: () => 'personal_vinyl_cycle'
  },
  'personal-hoop': {
    prompt: () => 'Recall Basketball to Court',
    panel: () => 'personal_hoop_shoot'
  },
  'personal-basketball': {
    prompt: () => 'Pick Up Basketball',
    panel: () => 'personal_basketball_pickup'
  },
  'personal-fidget-cradle': {
    prompt: () => "Click Newton's Cradle",
    panel: () => 'personal_fidget_cradle'
  },
  'personal-fidget-lava': {
    prompt: ({ personalLavaOn }) =>
      personalLavaOn === false ? 'Turn On Lava Lamp' : 'Turn Off Lava Lamp',
    panel: () => 'personal_fidget_lava'
  },
  'personal-fidget-duck': {
    prompt: () => 'Squeak Rubber Duck (Dev Wisdom)',
    panel: () => 'personal_fidget_duck'
  },
  'personal-floor-lamp': {
    prompt: ({ personalFloorLampOn }) =>
      personalFloorLampOn === false ? 'Turn On Floor Lamp' : 'Turn Off Floor Lamp',
    panel: () => 'personal_floor_lamp_toggle'
  },
  'personal-dnd-sign': {
    prompt: ({ personalDndOn }) =>
      personalDndOn ? 'Do Not Disturb: ON (Switch to Open)' : 'Set Do Not Disturb Sign',
    panel: () => 'personal_dnd_toggle'
  }
};

export function interactionPrompt(it: Interactable, ctx: InteractionContext = {}): string {
  return INTERACTION_REGISTRY[it.type].prompt({ ...ctx, interactableId: it.id });
}

export function resolveInteraction(it: Interactable): InteractionRequest {
  return {
    kind: INTERACTION_REGISTRY[it.type].panel(it),
    interactableId: it.id,
    deskId: it.deskId,
    agentId: it.agentId
  };
}

/** Only a fresh (non-repeat) E press activates; auto-repeat is ignored. */
export function isActivationKey(e: { code: string; repeat: boolean }): boolean {
  return e.code === 'KeyE' && !e.repeat;
}
