/**
 * Small things on top of furniture: a vase on a table, books on a sideboard.
 *
 * Items with a `surface` (measured from their model) carry the `stackable` items whose
 * center is on their top and whose base is at the top's height: those "riders" move, turn
 * and get copied with them, and drop to the floor when it is deleted.
 */
import { add, sub } from '../geometry/vec2'
import type { FurnitureItem, Id, Level, Vec2 } from '../model/types'
import { getFurniture } from './catalog'
import { normalizeAngle, rotate, type FurniturePose } from './placement'

/** How close (cm) an item's base must be to a top to count as standing on it. */
const RESTING = 2

export interface SurfaceSpot {
  /** The item whose top it is. */
  itemId: Id
  /** Height of the top above the level's floor, in cm. */
  height: number
}

/** Whether a plan point lies on the top of `item`. */
export function isOnTop(item: FurnitureItem, point: Vec2): boolean {
  const surface = getFurniture(item.catalogId)?.surface
  if (!surface) return false
  const local = rotate(sub(point, item.position), -item.rotation)
  const [x0, y0, x1, y1] = surface.rect
  if (local.x < x0 || local.x > x1 || local.y < y0 || local.y > y1) return false
  if (!surface.round) return true
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const rx = (x1 - x0) / 2
  const ry = (y1 - y0) / 2
  return ((local.x - cx) / rx) ** 2 + ((local.y - cy) / ry) ** 2 <= 1
}

/** The highest furniture top under a plan point, leaving out the items in `ignore`. */
export function surfaceUnder(
  level: Level,
  point: Vec2,
  ignore: ReadonlySet<Id> = new Set(),
): SurfaceSpot | null {
  let best: SurfaceSpot | null = null
  for (const item of Object.values(level.furniture)) {
    if (ignore.has(item.id) || !isOnTop(item, point)) continue
    const height = item.elevation + getFurniture(item.catalogId)!.surface!.height
    if (!best || height > best.height) best = { itemId: item.id, height }
  }
  return best
}

export const isStackable = (catalogId: string): boolean => !!getFurniture(catalogId)?.stackable

/** The stackable items standing on the top of item `id`. */
export function ridersOf(level: Level, id: Id): Id[] {
  const item = level.furniture[id]
  const surface = item && getFurniture(item.catalogId)?.surface
  if (!item || !surface) return []
  const top = item.elevation + surface.height
  return Object.values(level.furniture)
    .filter(
      (other) =>
        other.id !== id &&
        isStackable(other.catalogId) &&
        Math.abs(other.elevation - top) <= RESTING &&
        isOnTop(item, other.position),
    )
    .map((other) => other.id)
}

/**
 * Where riders end up when their carriers moved from `starts` to `moves`: they keep their
 * place on the top, turning with it. `riders` maps each rider to its carrier.
 */
export function carryRiders(
  riders: ReadonlyMap<Id, Id>,
  riderStarts: ReadonlyMap<Id, FurniturePose>,
  starts: ReadonlyMap<Id, FurniturePose>,
  moves: ReadonlyMap<Id, FurniturePose>,
): Map<Id, FurniturePose> {
  const out = new Map<Id, FurniturePose>()
  for (const [riderId, carrierId] of riders) {
    const rider = riderStarts.get(riderId)
    const from = starts.get(carrierId)
    const to = moves.get(carrierId)
    if (!rider || !from || !to) continue
    const turn = to.rotation - from.rotation
    out.set(riderId, {
      position: add(to.position, rotate(sub(rider.position, from.position), turn)),
      rotation: normalizeAngle(rider.rotation + turn),
    })
  }
  return out
}
