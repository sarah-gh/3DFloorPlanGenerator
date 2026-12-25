import { ridersOf } from '../furniture/stacking'
import { getWallsAtNode } from '../model/queries'
import type { Id, Level } from '../model/types'
import { deriveRooms, type DerivedRoom } from '../plan/rooms'
import { removeOpening } from './openings'
import { pruneRooms } from './rooms'
import { removeWall } from './walls'

export interface DeleteTarget {
  kind: 'wall' | 'node' | 'opening' | 'room' | 'furniture' | 'roof' | 'stair' | 'area'
  id: Id
}

/**
 * Deletes the targets from the level.
 * - A corner deletes every wall attached to it.
 * - A room deletes its walls that border no other room.
 */
export function deleteItems(level: Level, targets: readonly DeleteTarget[]): void {
  const rooms: DerivedRoom[] = deriveRooms(level)
  const walls = new Set<Id>()

  // Things on deleted furniture drop to the floor.
  const deleted = new Set(targets.filter((t) => t.kind === 'furniture').map((t) => t.id))
  for (const id of deleted) {
    for (const r of ridersOf(level, id)) if (!deleted.has(r)) level.furniture[r]!.elevation = 0
  }

  for (const t of targets) {
    if (t.kind === 'wall') walls.add(t.id)
    if (t.kind === 'node') for (const w of getWallsAtNode(level, t.id)) walls.add(w.id)
    if (t.kind === 'opening') removeOpening(level, t.id)
    if (t.kind === 'furniture') delete level.furniture[t.id]
    if (t.kind === 'roof') delete level.roofs[t.id]
    if (t.kind === 'stair') delete level.stairs[t.id]
    if (t.kind === 'area') delete level.areas[t.id]
    if (t.kind === 'room') {
      const room = rooms.find((r) => r.id === t.id)
      if (!room) continue
      const others = rooms.filter((r) => r.id !== t.id)
      for (const wallId of room.face.wallIds) {
        if (!others.some((o) => o.face.wallIds.includes(wallId))) walls.add(wallId)
      }
    }
  }

  for (const id of walls) if (level.walls[id]) removeWall(level, id)
  pruneRooms(level, deriveRooms(level))
}
