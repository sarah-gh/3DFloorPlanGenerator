/**
 * Where furniture sits on the plan: its footprint, snapping against walls, and whether a
 * spot is free.
 *
 * An item's local frame: width along x, depth along y, the front facing +y and the back
 * facing -y. `rotation` turns it clockwise on screen, in degrees.
 */
import { getWallSegment } from '../model/queries'
import type { Id, ItemSize, Level, Vec2 } from '../model/types'
import { projectOnSegment } from '../geometry/segment'
import { add, dot, normalize, perpendicular, scale, sub } from '../geometry/vec2'
import { footprintSize, getFurniture } from './catalog'

/** Rotates `v` clockwise on screen (plan y grows downward) by `deg` degrees. */
export function rotate(v: Vec2, deg: number): Vec2 {
  const r = (deg * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c }
}

/** Keeps an angle in [0, 360). */
export const normalizeAngle = (deg: number): number => ((deg % 360) + 360) % 360

/** The four corners of an item's footprint, clockwise on screen from its back-left corner. */
export function footprint(
  catalogId: string,
  position: Vec2,
  rotation: number,
  size?: ItemSize,
): Vec2[] {
  const { width, depth } = footprintSize(catalogId, size)
  const w = width / 2
  const d = depth / 2
  return [
    { x: -w, y: -d },
    { x: w, y: -d },
    { x: w, y: d },
    { x: -w, y: d },
  ].map((corner) => add(position, rotate(corner, rotation)))
}

export interface FurnitureSnap {
  position: Vec2
  rotation: number
  /** The wall the item's back was pushed against, if any. */
  wallId: Id | null
}

export interface FurnitureSnapOptions {
  /** How far (cm) from a wall an item's back still snaps to it. */
  tolerance: number
  /** Grid step for free placement, or null for none. */
  grid: number | null
}

/**
 * Places an item near `point`:
 * - Wall items always hang on the nearest wall within reach.
 * - Floor items push their back against a wall when their back is within `tolerance` of it,
 *   turning to face away from the wall.
 * - Otherwise the item stays at `point` (on the grid) with its current rotation.
 */
export function snapFurniture(
  level: Level,
  catalogId: string,
  point: Vec2,
  rotation: number,
  options: FurnitureSnapOptions,
  size?: ItemSize,
): FurnitureSnap {
  const def = getFurniture(catalogId)
  const placement = def?.placement ?? 'floor'
  const { depth } = footprintSize(catalogId, size)

  // Rugs lie wherever they are put: they do not back onto walls.
  if (placement !== 'ceiling' && !def?.rug) {
    // Wall items reach further: the pointer is usually somewhere in the room.
    const reach = placement === 'wall' ? Math.max(60, options.tolerance) : options.tolerance
    let best: { wallId: Id; gap: number; point: Vec2; n: Vec2; offset: number } | null = null
    for (const wall of Object.values(level.walls)) {
      if (wall.kind === 'railing' || wall.kind === 'fence') continue
      const { start, end } = getWallSegment(level, wall)
      const proj = projectOnSegment(point, start, end)
      const dir = normalize(sub(end, start))
      const left = perpendicular(dir)
      const side = dot(sub(point, proj.point), left) >= 0 ? 1 : -1
      const n = scale(left, side)
      const offset = wall.thickness / 2 + depth / 2
      // Distance between the item's back and the wall's face.
      const gap = Math.abs(dot(sub(point, proj.point), n) - offset)
      if (proj.distance > offset + reach) continue
      if (!best || gap < best.gap) best = { wallId: wall.id, gap, point: proj.point, n, offset }
    }
    if (best && (placement === 'wall' || best.gap <= options.tolerance)) {
      return {
        position: add(best.point, scale(best.n, best.offset)),
        rotation: normalizeAngle((Math.atan2(-best.n.x, best.n.y) * 180) / Math.PI),
        wallId: best.wallId,
      }
    }
  }

  const g = options.grid
  const position = g ? { x: Math.round(point.x / g) * g, y: Math.round(point.y / g) * g } : point
  return { position, rotation, wallId: null }
}

/** Separating axis test for two convex polygons. Touching edges do not count. */
function convexOverlap(a: readonly Vec2[], b: readonly Vec2[], margin: number): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]!
      const q = poly[(i + 1) % poly.length]!
      const axis = normalize(perpendicular(sub(q, p)))
      let minA = Infinity
      let maxA = -Infinity
      let minB = Infinity
      let maxB = -Infinity
      for (const v of a) {
        const t = dot(v, axis)
        minA = Math.min(minA, t)
        maxA = Math.max(maxA, t)
      }
      for (const v of b) {
        const t = dot(v, axis)
        minB = Math.min(minB, t)
        maxB = Math.max(maxB, t)
      }
      if (maxA - margin <= minB || maxB - margin <= minA) return false
    }
  }
  return true
}

/** The rectangle a wall covers on the plan. */
export function wallRectangle(level: Level, wallId: Id): Vec2[] {
  const wall = level.walls[wallId]!
  const { start, end } = getWallSegment(level, wall)
  const n = scale(perpendicular(normalize(sub(end, start))), wall.thickness / 2)
  return [add(start, n), add(end, n), sub(end, n), sub(start, n)]
}

/**
 * Whether an item at this spot runs into a wall. Ceiling and wall items never do: they hang
 * above the floor or on the wall's face. Items may touch a wall, with 1 cm to spare.
 */
export function blockedByWall(
  level: Level,
  catalogId: string,
  position: Vec2,
  rotation: number,
  size?: ItemSize,
): boolean {
  const placement = getFurniture(catalogId)?.placement ?? 'floor'
  if (placement !== 'floor') return false
  const shape = footprint(catalogId, position, rotation, size)
  return Object.values(level.walls).some((wall) =>
    convexOverlap(shape, wallRectangle(level, wall.id), 1),
  )
}

export interface FurniturePose {
  position: Vec2
  rotation: number
}

/**
 * Where items end up when dragged by `delta` from their starting poses, turned by `turn`.
 * A single item snaps like a placed one (backing onto walls); several items move together
 * on the grid. `options` null moves them freely. `blocked` is set when any runs into a wall.
 */
export function planFurnitureMove(
  level: Level,
  starts: ReadonlyMap<Id, FurniturePose>,
  delta: Vec2,
  turn: number,
  options: FurnitureSnapOptions | null,
): { moves: Map<Id, FurniturePose>; blocked: boolean } {
  const moves = new Map<Id, FurniturePose>()
  if (starts.size === 1) {
    const [id, start] = [...starts][0]!
    const item = level.furniture[id]
    if (item) {
      const target = add(start.position, delta)
      const rotation = normalizeAngle(start.rotation + turn)
      moves.set(
        id,
        options
          ? snapFurniture(level, item.catalogId, target, rotation, options, item.size)
          : { position: target, rotation },
      )
    }
  } else {
    const g = options?.grid
    const d = g ? { x: Math.round(delta.x / g) * g, y: Math.round(delta.y / g) * g } : delta
    for (const [id, start] of starts) {
      moves.set(id, { position: add(start.position, d), rotation: start.rotation })
    }
  }
  const blocked = [...moves].some(([id, m]) => {
    const item = level.furniture[id]
    return !!item && blockedByWall(level, item.catalogId, m.position, m.rotation, item.size)
  })
  return { moves, blocked }
}
