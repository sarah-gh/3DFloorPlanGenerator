/**
 * Painting: putting a finish on a surface, and reading the finish a surface has.
 */
import { containsPoint } from '../geometry/polygon'
import { projectOnSegment } from '../geometry/segment'
import { FINISHES } from '../model/defaults'
import { getWallSegment } from '../model/queries'
import type { Id, Level, ProjectSettings, SurfaceFinish, Vec2 } from '../model/types'
import type { SurfaceKind } from '../materials/catalog'
import type { DerivedRoom } from '../plan/rooms'
import { resolveWallFinish, wallSideAt, type WallSide, type WallSideRooms } from '../plan/wallSides'
import { getAutoRoof } from './roofs'
import { updateRoom } from './rooms'

/**
 * A surface that can be painted. Rooms are named by `DerivedRoom.key`, which (unlike the id)
 * does not change when painting a floor creates the room's record.
 */
export type PaintTarget =
  | { kind: 'wall-face'; wallId: Id; side: WallSide }
  /** Every wall face that faces one room, or the outside when `roomKey` is null. */
  | { kind: 'room-walls'; roomKey: string | null }
  | { kind: 'floor'; roomKey: string }
  | { kind: 'ceiling'; roomKey: string }
  | { kind: 'roof' }

export interface PaintContext {
  rooms: readonly DerivedRoom[]
  sides: ReadonlyMap<Id, WallSideRooms>
  settings: ProjectSettings
}

export const surfaceOf = (target: PaintTarget): SurfaceKind => {
  switch (target.kind) {
    case 'wall-face':
    case 'room-walls':
      return 'wall'
    case 'floor':
      return 'floor'
    case 'ceiling':
      return 'ceiling'
    case 'roof':
      return 'roof'
  }
}

/** Wall faces a target covers. */
export function wallFacesOf(
  target: PaintTarget,
  ctx: Pick<PaintContext, 'sides' | 'rooms'>,
): { wallId: Id; side: WallSide }[] {
  if (target.kind === 'wall-face') return [{ wallId: target.wallId, side: target.side }]
  if (target.kind !== 'room-walls') return []
  let roomId: Id | null = null
  if (target.roomKey !== null) {
    const room = ctx.rooms.find((r) => r.key === target.roomKey)
    if (!room) return []
    roomId = room.id
  }
  const faces: { wallId: Id; side: WallSide }[] = []
  for (const [wallId, rooms] of ctx.sides) {
    for (const side of ['left', 'right'] as const) {
      if (rooms[side] === roomId) faces.push({ wallId, side })
    }
  }
  return faces
}

/** The derived room with a key, if it still exists. */
const roomByKey = (ctx: Pick<PaintContext, 'rooms'>, key: string) =>
  ctx.rooms.find((r) => r.key === key)

/** Puts `finish` on the target. Returns false when the target no longer exists. */
export function paint(
  level: Level,
  target: PaintTarget,
  finish: SurfaceFinish,
  ctx: PaintContext,
): boolean {
  const copy = () => ({ ...finish })
  switch (target.kind) {
    case 'wall-face':
    case 'room-walls': {
      const faces = wallFacesOf(target, ctx)
      for (const { wallId, side } of faces) {
        const wall = level.walls[wallId]
        if (wall) wall[side] = copy()
      }
      return faces.length > 0
    }
    case 'floor':
    case 'ceiling': {
      const room = roomByKey(ctx, target.roomKey)
      if (!room) return false
      const current = room.room?.ceiling ?? { enabled: true, finish: FINISHES.ceiling }
      updateRoom(
        level,
        room,
        target.kind === 'floor'
          ? { floor: copy() }
          : { ceiling: { enabled: current.enabled, finish: copy() } },
      )
      return true
    }
    case 'roof': {
      const roof = getAutoRoof(level)
      if (!roof) return false
      roof.finish = copy()
      return true
    }
  }
}

/** The finish a target shows now, for the eyedropper. Null when it does not exist. */
export function readFinish(
  level: Level,
  target: PaintTarget,
  ctx: PaintContext,
): SurfaceFinish | null {
  switch (target.kind) {
    case 'wall-face':
    case 'room-walls': {
      const face = wallFacesOf(target, ctx)[0]
      const wall = face && level.walls[face.wallId]
      return wall ? resolveWallFinish(wall, face.side, ctx.sides.get(wall.id), ctx.settings) : null
    }
    case 'floor':
    case 'ceiling': {
      const room = roomByKey(ctx, target.roomKey)
      if (!room) return null
      if (target.kind === 'floor') return room.room?.floor ?? FINISHES.floor
      return room.room?.ceiling.finish ?? FINISHES.ceiling
    }
    case 'roof':
      return getAutoRoof(level)?.finish ?? null
  }
}

/** A stable key for a target, to tell whether the pointer moved to another surface. */
export const targetKey = (t: PaintTarget | null): string => {
  if (!t) return ''
  switch (t.kind) {
    case 'wall-face':
      return `wall:${t.wallId}:${t.side}`
    case 'room-walls':
      return `room-walls:${t.roomKey ?? 'outside'}`
    case 'floor':
    case 'ceiling':
      return `${t.kind}:${t.roomKey}`
    case 'roof':
      return 'roof'
  }
}

/**
 * The paintable surface at a plan point: the face of the nearest wall under the point
 * (the face on the point's side), else the floor of the room around it. With `wholeRoom`, a
 * wall face widens to every face of the room it faces (or of the outside).
 */
export function paintTargetAt(
  level: Level,
  ctx: Pick<PaintContext, 'rooms' | 'sides'>,
  point: Vec2,
  tolerance: number,
  wholeRoom = false,
): PaintTarget | null {
  let best: { wallId: Id; d: number } | null = null
  for (const wall of Object.values(level.walls)) {
    const { start, end } = getWallSegment(level, wall)
    const d = projectOnSegment(point, start, end).distance
    if (d <= wall.thickness / 2 + tolerance && (!best || d < best.d)) best = { wallId: wall.id, d }
  }
  if (best) {
    const wall = level.walls[best.wallId]!
    const side = wallSideAt(level, wall, point)
    if (!wholeRoom) return { kind: 'wall-face', wallId: wall.id, side }
    return { kind: 'room-walls', roomKey: roomKeyOf(ctx, ctx.sides.get(wall.id)?.[side] ?? null) }
  }
  for (const room of ctx.rooms) {
    if (containsPoint(room.face.polygon, point)) return { kind: 'floor', roomKey: room.key }
  }
  return null
}

/** The key of a derived room given its id (null stays null: the outside). */
export const roomKeyOf = (ctx: Pick<PaintContext, 'rooms'>, roomId: Id | null): string | null =>
  roomId === null ? null : (ctx.rooms.find((r) => r.id === roomId)?.key ?? null)
