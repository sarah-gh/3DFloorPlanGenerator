/**
 * Snapping for plan editing tools.
 *
 * Order of preference: an existing corner (node), a point on a wall, then the angle
 * constraint from the previous point, alignment with other corners, and the grid.
 */
import { getWallSegment } from '../model/queries'
import type { Id, Level, Vec2 } from '../model/types'
import { projectOnSegment } from '../geometry/segment'
import { add, angleDeg, cross, distance, fromAngleDeg, sub } from '../geometry/vec2'

export interface SnapOptions {
  grid: boolean
  gridSize: number
  angle: boolean
  angleStep: number
  objects: boolean
  /** Snap distance in plan units (cm); usually a fixed number of screen pixels. */
  tolerance: number
  /** Previous point of the gesture (e.g. the wall start), for angle snapping. */
  from?: Vec2
  /** Nodes to ignore (e.g. the node being dragged). */
  excludeNodeIds?: ReadonlySet<Id>
  /** Walls to ignore (e.g. walls attached to the node being dragged). */
  excludeWallIds?: ReadonlySet<Id>
}

export type SnapKind = 'node' | 'wall' | 'angle' | 'align' | 'grid' | 'free'

/** A guide line to show while aligned with another corner. */
export interface SnapGuide {
  from: Vec2
  to: Vec2
}

export interface SnapResult {
  point: Vec2
  kind: SnapKind
  nodeId?: Id
  wallId?: Id
  guides: SnapGuide[]
}

const roundTo = (v: number, step: number) => Math.round(v / step) * step

export function snapPoint(level: Level, raw: Vec2, options: SnapOptions): SnapResult {
  const { tolerance, from } = options

  if (options.objects) {
    let best: { id: Id; d: number } | null = null
    for (const node of Object.values(level.nodes)) {
      if (options.excludeNodeIds?.has(node.id)) continue
      const d = distance(node.position, raw)
      if (d <= tolerance && (!best || d < best.d)) best = { id: node.id, d }
    }
    if (best) {
      return {
        point: { ...level.nodes[best.id]!.position },
        kind: 'node',
        nodeId: best.id,
        guides: [],
      }
    }
  }

  // The direction constraint from the previous point, if angle snapping applies.
  let ray: { origin: Vec2; dir: Vec2 } | null = null
  if (from && options.angle && distance(from, raw) > 1e-6) {
    const angle = roundTo(angleDeg(sub(raw, from)), options.angleStep)
    ray = { origin: from, dir: fromAngleDeg(angle) }
  }

  if (options.objects) {
    let best: { wallId: Id; point: Vec2; d: number } | null = null
    for (const wall of Object.values(level.walls)) {
      if (options.excludeWallIds?.has(wall.id)) continue
      const seg = getWallSegment(level, wall)
      const hit = projectOnSegment(raw, seg.start, seg.end)
      if (hit.distance > tolerance || (best && hit.distance >= best.d)) continue
      let point = hit.point
      if (ray) {
        // Prefer where the constrained direction crosses the wall, for clean joins.
        const wallDir = sub(seg.end, seg.start)
        const denom = cross(ray.dir, wallDir)
        if (Math.abs(denom) > 1e-9) {
          const t = cross(sub(seg.start, ray.origin), wallDir) / denom
          const crossing = add(ray.origin, { x: ray.dir.x * t, y: ray.dir.y * t })
          const onWall = projectOnSegment(crossing, seg.start, seg.end)
          if (t > 0 && onWall.distance < 1e-6 && distance(crossing, raw) <= tolerance * 2) {
            point = crossing
          }
        }
      }
      best = { wallId: wall.id, point, d: hit.distance }
    }
    if (best) return { point: best.point, kind: 'wall', wallId: best.wallId, guides: [] }
  }

  if (ray) {
    const along = (raw.x - ray.origin.x) * ray.dir.x + (raw.y - ray.origin.y) * ray.dir.y
    const len = options.grid ? roundTo(along, options.gridSize) : along
    const point = add(ray.origin, { x: ray.dir.x * len, y: ray.dir.y * len })
    return { point, kind: 'angle', guides: [] }
  }

  let point = options.grid
    ? { x: roundTo(raw.x, options.gridSize), y: roundTo(raw.y, options.gridSize) }
    : { ...raw }
  let kind: SnapKind = options.grid ? 'grid' : 'free'

  const guides: SnapGuide[] = []
  if (options.objects) {
    let alignX: Vec2 | null = null
    let alignY: Vec2 | null = null
    for (const node of Object.values(level.nodes)) {
      if (options.excludeNodeIds?.has(node.id)) continue
      const p = node.position
      if (
        Math.abs(p.x - raw.x) <= tolerance &&
        (!alignX || distance(p, raw) < distance(alignX, raw))
      )
        alignX = p
      if (
        Math.abs(p.y - raw.y) <= tolerance &&
        (!alignY || distance(p, raw) < distance(alignY, raw))
      )
        alignY = p
    }
    if (alignX) point = { ...point, x: alignX.x }
    if (alignY) point = { ...point, y: alignY.y }
    if (alignX) guides.push({ from: alignX, to: point })
    if (alignY) guides.push({ from: alignY, to: point })
    if (alignX || alignY) kind = 'align'
  }

  return { point, kind, guides }
}
