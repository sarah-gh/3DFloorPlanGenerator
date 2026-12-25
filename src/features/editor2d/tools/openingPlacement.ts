import { getWallLength, getWallSegment } from '@/core/model/queries'
import { openingFits } from '@/core/operations/openings'
import { projectOnSegment } from '@/core/geometry/segment'
import { add, normalize, perpendicular, scale, sub } from '@/core/geometry/vec2'
import type { Id, Level, Vec2 } from '@/core/model/types'

export interface OpeningSpot {
  wallId: Id
  offset: number
  fits: boolean
  /** Footprint of the opening on the wall, for previews. */
  polygon: Vec2[]
}

/**
 * Where an opening of `width` would go for a pointer at `point`: on the nearest wall within
 * reach, centered at the pointer, snapped to `step` along the wall and to the wall's middle.
 */
export function findOpeningSpot(
  level: Level,
  point: Vec2,
  width: number,
  reach: number,
  step: number | null,
  ignoreId?: Id,
): OpeningSpot | null {
  let best: { wallId: Id; d: number; t: number } | null = null
  for (const wall of Object.values(level.walls)) {
    if (wall.kind === 'fence') continue
    const { start, end } = getWallSegment(level, wall)
    const hit = projectOnSegment(point, start, end)
    if (hit.distance <= wall.thickness / 2 + reach && (!best || hit.distance < best.d)) {
      best = { wallId: wall.id, d: hit.distance, t: hit.t }
    }
  }
  if (!best) return null

  const wall = level.walls[best.wallId]!
  const len = getWallLength(level, wall)
  let offset = best.t * len
  if (Math.abs(offset - len / 2) <= reach) offset = len / 2
  else if (step) offset = Math.round(offset / step) * step
  offset = Math.min(Math.max(offset, width / 2), len - width / 2)

  const { start, end } = getWallSegment(level, wall)
  const dir = normalize(sub(end, start))
  const n = perpendicular(dir)
  const c = add(start, scale(dir, offset))
  const hw = scale(dir, width / 2)
  const ht = scale(n, wall.thickness / 2)
  const polygon = [
    add(sub(c, hw), ht),
    add(add(c, hw), ht),
    sub(add(c, hw), ht),
    sub(sub(c, hw), ht),
  ]
  return {
    wallId: wall.id,
    offset,
    fits: width <= len && openingFits(level, wall.id, offset, width, ignoreId),
    polygon,
  }
}
