/**
 * Pure visibility logic for 3D office object labels (`ObjectLabel`).
 * Separated from React/Three.js so it can be unit-tested in Node.
 */
import { DOORWAYS, ROOMS, type RoomDef, type Vec3 } from './worldConfig.js';

/** Default maximum distance (m) from the camera at which an object label is visible. */
export const OBJECT_LABEL_MAX_DISTANCE = 7;

const ROOM_WALL_TOLERANCE = 0.35;
const DOORWAY_THRESHOLD_PADDING = 1.0;

function isPointInsideRoom(pos: Vec3, room: RoomDef, tolerance = ROOM_WALL_TOLERANCE): boolean {
  const [cx, , cz] = room.center;
  const [w, d] = room.size;
  return (
    Math.abs(pos[0] - cx) <= w / 2 + tolerance &&
    Math.abs(pos[2] - cz) <= d / 2 + tolerance
  );
}

/** Finds the room containing `pos`, or `undefined` if outside all defined rooms. */
export function findRoomForPoint(pos: Vec3): RoomDef | undefined {
  return ROOMS.find((room) => isPointInsideRoom(pos, room));
}

/**
 * Determines whether an object's floating HTML label at `labelWorldPos` should be
 * visible from `cameraPos`. Hides the label when the camera is farther than
 * `maxDistance` or when the camera is in a different room (preventing wall bleed-through),
 * while allowing visibility from connected doorway thresholds.
 */
export function isObjectLabelVisibleFrom(
  cameraPos: Vec3,
  labelWorldPos: Vec3,
  maxDistance: number = OBJECT_LABEL_MAX_DISTANCE,
  roomId?: RoomDef['id']
): boolean {
  const dist = Math.hypot(
    cameraPos[0] - labelWorldPos[0],
    cameraPos[1] - labelWorldPos[1],
    cameraPos[2] - labelWorldPos[2]
  );
  if (dist > maxDistance) {
    return false;
  }

  const targetRoom = roomId
    ? ROOMS.find((r) => r.id === roomId)
    : findRoomForPoint(labelWorldPos);
  if (!targetRoom) {
    return true;
  }

  if (isPointInsideRoom(cameraPos, targetRoom)) {
    return true;
  }

  // Allow visibility when standing in a doorway threshold connected to the object's room.
  for (const door of DOORWAYS) {
    if (door.fromRoom !== targetRoom.id && door.toRoom !== targetRoom.id) {
      continue;
    }
    const doorDist = Math.hypot(
      cameraPos[0] - door.position[0],
      cameraPos[2] - door.position[2]
    );
    if (doorDist <= door.width / 2 + DOORWAY_THRESHOLD_PADDING) {
      return true;
    }
  }

  return false;
}
