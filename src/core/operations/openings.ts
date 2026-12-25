import { DEFAULTS } from '../model/defaults'
import { createId } from '../model/factory'
import { getWallLength } from '../model/queries'
import type { Id, Level, Opening, OpeningKind } from '../model/types'
import { deriveRooms } from '../plan/rooms'
import { wallSideRooms } from '../plan/wallSides'
import { clampOpenings } from './walls'

const SIZE_DEFAULTS: Record<OpeningKind, { width: number; height: number; sillHeight: number }> = {
  door: { ...DEFAULTS.door, sillHeight: 0 },
  window: { ...DEFAULTS.window },
  arch: { ...DEFAULTS.arch, sillHeight: 0 },
}

export interface NewOpeningOptions {
  wallId: Id
  kind: OpeningKind
  catalogId: string
  offset: number
  width?: number
  height?: number
  sillHeight?: number
}

/** Adds a door, window or arch to a wall. Returns null if the wall is too short for it. */
export function addOpening(level: Level, options: NewOpeningOptions): Id | null {
  const wall = level.walls[options.wallId]
  if (!wall) throw new Error(`Wall ${options.wallId} not found`)
  const defaults = SIZE_DEFAULTS[options.kind]
  const width = options.width ?? defaults.width
  if (width > getWallLength(level, wall)) return null

  const id = createId(options.kind)
  level.openings[id] = {
    id,
    wallId: options.wallId,
    kind: options.kind,
    catalogId: options.catalogId,
    offset: options.offset,
    width,
    height: options.height ?? defaults.height,
    sillHeight: options.sillHeight ?? defaults.sillHeight,
    hingeSide: 'start',
    flipped: false,
  }
  clampOpenings(level, options.wallId)
  return id
}

export type OpeningPatch = Partial<Omit<Opening, 'id' | 'kind'>>

export function updateOpening(level: Level, openingId: Id, patch: OpeningPatch): void {
  const opening = level.openings[openingId]
  if (!opening) throw new Error(`Opening ${openingId} not found`)
  Object.assign(opening, patch)
  clampOpenings(level, opening.wallId)
}

/**
 * Whether an opening of `width` centered at `offset` fits on the wall: inside the wall and
 * not overlapping its other openings (`ignoreId` is the opening being moved, if any).
 */
export function openingFits(
  level: Level,
  wallId: Id,
  offset: number,
  width: number,
  ignoreId?: Id,
): boolean {
  const wall = level.walls[wallId]
  if (!wall) return false
  const len = getWallLength(level, wall)
  if (offset - width / 2 < -1e-6 || offset + width / 2 > len + 1e-6) return false
  return Object.values(level.openings).every(
    (o) =>
      o.id === ignoreId ||
      o.wallId !== wallId ||
      Math.abs(o.offset - offset) >= (o.width + width) / 2 - 1e-6,
  )
}

export function removeOpening(level: Level, openingId: Id): void {
  delete level.openings[openingId]
}

/**
 * Points a door's swing into a room. A door swings toward its wall's left face unless
 * `flipped`; when only the right face has a room, flip it so the door opens inward.
 */
export function swingIntoRoom(level: Level, openingId: Id): void {
  const opening = level.openings[openingId]
  if (!opening || opening.kind !== 'door') return
  const sides = wallSideRooms(level, deriveRooms(level)).get(opening.wallId)
  if (!sides) return
  if (!sides.left && sides.right) opening.flipped = true
  else if (sides.left && !sides.right) opening.flipped = false
}
