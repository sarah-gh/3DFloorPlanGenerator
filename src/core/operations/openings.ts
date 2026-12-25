import { DEFAULTS } from '../model/defaults'
import { createId } from '../model/factory'
import { getWallLength } from '../model/queries'
import type { Id, Level, Opening, OpeningKind } from '../model/types'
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

export function removeOpening(level: Level, openingId: Id): void {
  delete level.openings[openingId]
}
