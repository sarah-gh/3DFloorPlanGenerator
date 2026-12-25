import { FINISHES } from '../model/defaults'
import { createId } from '../model/factory'
import type { Id, Level, Room } from '../model/types'
import type { DerivedRoom } from '../plan/rooms'

export type RoomPatch = Partial<Pick<Room, 'name' | 'floor' | 'ceiling'>>

export function defaultRoom(id: Id, derived: Pick<DerivedRoom, 'labelPoint'>): Room {
  return {
    id,
    name: 'Room',
    anchor: { ...derived.labelPoint },
    floor: { ...FINISHES.floor },
    ceiling: { enabled: true, finish: { ...FINISHES.ceiling } },
  }
}

/**
 * Updates a detected room. A room the user has not edited yet has no Room record; one is
 * created here, anchored at the room's label point. Returns the Room record's id.
 */
export function updateRoom(level: Level, derived: DerivedRoom, patch: RoomPatch): Id {
  let room = derived.room ? level.rooms[derived.room.id] : undefined
  if (!room) {
    room = defaultRoom(createId('room'), derived)
    level.rooms[room.id] = room
  }
  Object.assign(room, patch)
  return room.id
}

/** Removes Room records whose room no longer exists (its walls were removed). */
export function pruneRooms(level: Level, derived: readonly DerivedRoom[]): void {
  const alive = new Set(derived.map((d) => d.room?.id).filter(Boolean))
  for (const id of Object.keys(level.rooms)) {
    if (!alive.has(id)) delete level.rooms[id]
  }
}
