import { describe, expect, it } from 'vitest';
import {
  buildInteractables,
  buildOccluders,
  deskLocalToWorld,
  findTarget,
  insideRoom,
  interactionPrompt,
  isActivationKey,
  rayObb,
  resolveInteraction,
  segmentBlocked
} from './interaction.js';
import type { Interactable, Obb, Occluder } from './interaction.js';
import {
  CINEMA_SEATS,
  INTERACTION_RANGE,
  PROJECTOR_SCREEN,
  RGB_LIGHT_SWITCH,
  WORKSTATIONS
} from './worldConfig.js';
import type { Vec3 } from './worldConfig.js';

const occluders = buildOccluders();
const noAgents = buildInteractables(new Map());
const withAgentAtDesk1 = buildInteractables(new Map([['desk-1', 'agent-1']]));

function dirTo(from: Vec3, to: Vec3): Vec3 {
  return [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
}

describe('rayObb', () => {
  const box: Obb = { center: [0, 0, 0], half: [1, 1, 1], rotY: 0 };

  it('hits a box in front and reports entry distance', () => {
    expect(rayObb([0, 0, 5], [0, 0, -1], box)).toBeCloseTo(4);
  });

  it('misses when pointing away or offset', () => {
    expect(rayObb([0, 0, 5], [0, 0, 1], box)).toBeNull();
    expect(rayObb([3, 0, 5], [0, 0, -1], box)).toBeNull();
  });

  it('respects box rotation', () => {
    const rotated: Obb = { center: [0, 0, 0], half: [2, 1, 0.1], rotY: Math.PI / 2 };
    // Rotated 90deg about Y: the long axis now lies along Z.
    expect(rayObb([0, 0, 1.5], [0, 0, -1], rotated)).toBeCloseTo(0, 1);
    expect(rayObb([1.5, 0, 0], [-1, 0, 0], rotated)).toBeCloseTo(1.4, 1);
  });

  it('deskLocalToWorld honors desk rotation', () => {
    const desk4 = WORKSTATIONS.find((w) => w.deskId === 'desk-4')!;
    // desk-4 faces -Z (rotation 180): local -Z (creature side) maps to world +Z.
    expect(deskLocalToWorld(desk4, [0, 0, -0.9])[2]).toBeCloseTo(desk4.position[2] + 0.9);
  });
});

describe('findTarget', () => {
  it('targets the computer when aiming at the monitor within range', () => {
    const eye: Vec3 = [0, 1.65, -1.8];
    const hit = findTarget(eye, dirTo(eye, [0, 1.06, -3.05]), noAgents, occluders);
    expect(hit?.interactable.id).toBe('computer:desk-2');
    expect(hit!.distance).toBeLessThanOrEqual(INTERACTION_RANGE);
  });

  it('targets the desk when aiming at the desk surface', () => {
    const eye: Vec3 = [0, 1.65, -1.8];
    const hit = findTarget(eye, dirTo(eye, [0, 0.75, -2.7]), noAgents, occluders);
    expect(hit?.interactable.id).toBe('desk:desk-2');
  });

  it('works for desks rotated 180 degrees', () => {
    const eye: Vec3 = [-4, 1.65, 0.8];
    const hit = findTarget(eye, dirTo(eye, [-4, 1.06, 2.05]), noAgents, occluders);
    expect(hit?.interactable.id).toBe('computer:desk-4');
  });

  it('does not target anything beyond the interaction range', () => {
    const eye: Vec3 = [0, 1.65, 1.5];
    expect(findTarget(eye, dirTo(eye, [0, 1.06, -3.05]), noAgents, occluders)).toBeNull();
  });

  it('does not target when not looking at an interactable', () => {
    const eye: Vec3 = [0, 1.65, -1.8];
    expect(findTarget(eye, [0, 0, 1], noAgents, occluders)).toBeNull();
    expect(findTarget(eye, [0, 1, 0], noAgents, occluders)).toBeNull();
  });

  it('only exposes a creature target when a creature is seated at the desk', () => {
    const eye: Vec3 = [-4, 1.65, -2.0];
    const dir = dirTo(eye, [-4, 1.35, -3.9]);
    expect(findTarget(eye, dir, noAgents, occluders)).toBeNull();
    const hit = findTarget(eye, dir, withAgentAtDesk1, occluders);
    expect(hit?.interactable.id).toBe('creature:desk-1');
    expect(hit?.interactable.agentId).toBe('agent-1');
  });

  it('targets the wall-mounted task board', () => {
    const eye: Vec3 = [-5.5, 1.65, 0];
    const hit = findTarget(eye, [-1, 0, 0], noAgents, occluders);
    expect(hit?.interactable.type).toBe('task_board');
  });

  it('is blocked by an occluder between the camera and the target', () => {
    const eye: Vec3 = [0, 1.65, -1.8];
    const wall: Occluder = {
      id: 'test-wall',
      box: { center: [0, 1.5, -2.4], half: [3, 2, 0.1], rotY: 0 }
    };
    const dir = dirTo(eye, [0, 1.06, -3.05]);
    expect(findTarget(eye, dir, noAgents, [wall])).toBeNull();
    expect(findTarget(eye, dir, noAgents, [])).not.toBeNull();
  });

  it('never targets through room walls', () => {
    const outside: Interactable = {
      id: 'computer:outside',
      type: 'computer',
      deskId: null,
      agentId: null,
      box: { center: [7.8, 1.5, 0], half: [0.3, 0.3, 0.3], rotY: 0 },
      ignoreOccluderId: null
    };
    const eye: Vec3 = [6, 1.5, 0];
    expect(findTarget(eye, [1, 0, 0], [outside], [])).toBeNull();
  });

  it('picks the nearest hit when targets overlap along the ray', () => {
    const near: Interactable = {
      id: 'desk:near',
      type: 'desk',
      deskId: null,
      agentId: null,
      box: { center: [0, 1.5, -1], half: [0.3, 0.3, 0.3], rotY: 0 },
      ignoreOccluderId: null
    };
    const far: Interactable = { ...near, id: 'desk:far', box: { ...near.box, center: [0, 1.5, -2] } };
    const hit = findTarget([0, 1.5, 0.5], [0, 0, -1], [far, near], []);
    expect(hit?.interactable.id).toBe('desk:near');
  });
});

describe('segmentBlocked / insideRoom', () => {
  it('detects desks between two points and respects ignore id', () => {
    const desk2 = occluders.find((o) => o.id === 'desk-2')!;
    const from: Vec3 = [0, 0.5, -1.8];
    const to: Vec3 = [0, 0.5, -4.2];
    expect(segmentBlocked(from, to, occluders)).toBe(true);
    expect(segmentBlocked(from, to, [desk2], 'desk-2')).toBe(false);
  });

  it('reports points outside any room and inside connected rooms', () => {
    expect(insideRoom([0, 1, 0])).toBe(true);
    expect(insideRoom([-13, 1, -2])).toBe(true);
    expect(insideRoom([13, 1, -3])).toBe(true);
    expect(insideRoom([5, 1, 11])).toBe(true);
    expect(insideRoom([9, 1, 4])).toBe(false);
    expect(insideRoom([-15, 1, 10])).toBe(false);
  });
});

describe('interaction registry', () => {
  const byId = (list: Interactable[], id: string): Interactable => list.find((i) => i.id === id)!;

  it('opens the terminal for a computer with a seated creature', () => {
    const req = resolveInteraction(byId(withAgentAtDesk1, 'computer:desk-1'));
    expect(req).toMatchObject({ kind: 'terminal', agentId: 'agent-1', deskId: 'desk-1' });
  });

  it('falls back to the desk panel for a computer with no creature', () => {
    expect(resolveInteraction(byId(noAgents, 'computer:desk-1')).kind).toBe('desk_info');
  });

  it('opens agent details for a creature, the task board for the board, desk info for a desk', () => {
    expect(resolveInteraction(byId(withAgentAtDesk1, 'creature:desk-1')).kind).toBe('agent_details');
    expect(resolveInteraction(byId(noAgents, 'task_board:task-board-1')).kind).toBe('task_board');
    expect(resolveInteraction(byId(noAgents, 'desk:desk-3')).kind).toBe('desk_info');
  });

  it('builds contextual prompts', () => {
    expect(interactionPrompt(byId(noAgents, 'computer:desk-1'))).toBe('Inspect Computer');
    expect(interactionPrompt(byId(withAgentAtDesk1, 'creature:desk-1'), { agentName: 'Fox' })).toBe(
      'Talk to Fox'
    );
    expect(interactionPrompt(byId(noAgents, 'task_board:task-board-1'))).toBe('Open Task Board');
  });

  it('ignores key auto-repeat and non-E keys', () => {
    expect(isActivationKey({ code: 'KeyE', repeat: false })).toBe(true);
    expect(isActivationKey({ code: 'KeyE', repeat: true })).toBe(false);
    expect(isActivationKey({ code: 'KeyW', repeat: false })).toBe(false);
  });

  it('targets and toggles the RGB wall switch', () => {
    const sw = byId(noAgents, RGB_LIGHT_SWITCH.id);
    expect(sw.type).toBe('rgb-switch');
    expect(resolveInteraction(sw).kind).toBe('rgb_toggle');
    expect(interactionPrompt(sw, { rgbLightsOn: true })).toBe('Turn Off RGB Lights');
    expect(interactionPrompt(sw, { rgbLightsOn: false })).toBe('Turn On RGB Lights');

    const hit = findTarget(
      [RGB_LIGHT_SWITCH.position[0] + 1.5, RGB_LIGHT_SWITCH.position[1], RGB_LIGHT_SWITCH.position[2]],
      [-1, 0, 0],
      noAgents,
      occluders
    );
    expect(hit?.interactable.id).toBe(RGB_LIGHT_SWITCH.id);
  });

  it('targets, prompts, and resolves all Cinema Room seats and keeps the screen targetable while seated', () => {
    for (const seat of CINEMA_SEATS) {
      const target = byId(noAgents, seat.id);
      expect(target).toBeDefined();
      expect(target.type).toBe('cinema-seat');
      expect(resolveInteraction(target)).toMatchObject({
        kind: 'cinema_sit_toggle',
        interactableId: seat.id
      });
      expect(interactionPrompt(target)).toBe(`Sit in Cinema Seat (Row ${seat.row})`);
      expect(interactionPrompt(target, { activeCinemaSeatId: seat.id })).toBe(
        'Stand Up from Cinema Seat [Space]'
      );

      // Standing at the seat's stand spot looking at the seat hits the seat interactable
      const eyeFromStand: Vec3 = [seat.standPosition[0], 1.55, seat.standPosition[2]];
      const seatCenter: Vec3 = [seat.position[0], seat.position[1] + 0.55, seat.position[2]];
      const seatHit = findTarget(eyeFromStand, dirTo(eyeFromStand, seatCenter), noAgents, occluders);
      expect(seatHit?.interactable.id).toBe(seat.id);

      // While seated looking along the seat's initial gaze, the crosshair targets the projector screen
      const lookDir: Vec3 = [
        -Math.sin(seat.seatYaw) * Math.cos(seat.seatPitch),
        Math.sin(seat.seatPitch),
        -Math.cos(seat.seatYaw) * Math.cos(seat.seatPitch)
      ];
      const screenHit = findTarget(seat.seatCameraPos, lookDir, noAgents, occluders);
      expect(screenHit?.interactable.id).toBe(PROJECTOR_SCREEN.id);
    }
  });
});
