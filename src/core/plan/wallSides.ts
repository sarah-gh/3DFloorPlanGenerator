/**
 * Which room lies on each face of each wall, and the finish each face ends up with.
 */
import type { Id, Level, ProjectSettings, SurfaceFinish, Wall } from '../model/types'
import type { DerivedRoom } from './rooms'

export type WallSide = 'left' | 'right'

export interface WallSideRooms {
  left: Id | null
  right: Id | null
}

/**
 * Room faces are traced clockwise on screen, so the room lies on the right of each step.
 * A wall traced from its start to its end therefore has the room on its right face, and a
 * wall traced the other way has it on its left face.
 */
export function wallSideRooms(level: Level, rooms: readonly DerivedRoom[]): Map<Id, WallSideRooms> {
  const sides = new Map<Id, WallSideRooms>()
  for (const id of Object.keys(level.walls)) sides.set(id, { left: null, right: null })
  for (const room of rooms) {
    const { nodeIds, wallIds } = room.face
    wallIds.forEach((wallId, i) => {
      const wall = level.walls[wallId]!
      const entry = sides.get(wallId)!
      if (wall.startNodeId === nodeIds[i]) entry.right = room.id
      else entry.left = room.id
    })
  }
  return sides
}

/** The finish a wall face shows: its own, or the project default for its position. */
export function resolveWallFinish(
  wall: Wall,
  side: WallSide,
  sides: WallSideRooms | undefined,
  settings: ProjectSettings,
): SurfaceFinish {
  const own = wall[side]
  if (own) return own
  return sides?.[side] ? settings.interiorFinish : settings.exteriorFinish
}
