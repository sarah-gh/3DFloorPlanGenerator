/**
 * Finding what lies under a point of the plan, for selection and hover.
 */
import { getWallSegment } from '../model/queries'
import type { Id, Level, Opening, Vec2 } from '../model/types'
import { containsPoint } from '../geometry/polygon'
import { projectOnSegment } from '../geometry/segment'
import { distance, lerp, normalize, sub } from '../geometry/vec2'
import { footprint } from '../furniture/placement'
import { footprintSize } from '../furniture/catalog'
import { stairFootprint } from '../operations/stairs'
import type { DerivedRoom } from './rooms'

export type HitKind = 'node' | 'opening' | 'furniture' | 'stair' | 'wall' | 'room' | 'area'

export interface Hit {
  kind: HitKind
  id: Id
}

/** Center of an opening and the direction of its wall. */
export function openingFrame(level: Level, opening: Opening): { center: Vec2; dir: Vec2 } {
  const wall = level.walls[opening.wallId]!
  const { start, end } = getWallSegment(level, wall)
  const len = distance(start, end)
  const dir = normalize(sub(end, start))
  return { center: lerp(start, end, len === 0 ? 0 : opening.offset / len), dir }
}

/**
 * The topmost thing at `point`: a corner, an opening, furniture, stairs, a wall, a room,
 * then an outdoor area.
 * `tolerance` is the pick distance in plan units (cm).
 */
export function hitTest(
  level: Level,
  rooms: readonly DerivedRoom[],
  point: Vec2,
  tolerance: number,
): Hit | null {
  for (const node of Object.values(level.nodes)) {
    if (distance(node.position, point) <= tolerance) return { kind: 'node', id: node.id }
  }

  for (const opening of Object.values(level.openings)) {
    const wall = level.walls[opening.wallId]
    if (!wall) continue
    const { center, dir } = openingFrame(level, opening)
    const half = opening.width / 2
    const a = { x: center.x - dir.x * half, y: center.y - dir.y * half }
    const b = { x: center.x + dir.x * half, y: center.y + dir.y * half }
    if (projectOnSegment(point, a, b).distance <= wall.thickness / 2 + tolerance / 2) {
      return { kind: 'opening', id: opening.id }
    }
  }

  // Of overlapping items, the one on top wins (a vase on a table), then the smallest (a
  // table on a rug).
  let bestItem: { id: Id; area: number; elevation: number } | null = null
  for (const item of Object.values(level.furniture)) {
    const shape = footprint(item.catalogId, item.position, item.rotation, item.size)
    if (!containsPoint(shape, point)) continue
    const { width, depth } = footprintSize(item.catalogId, item.size)
    const area = width * depth
    const higher = bestItem && item.elevation > bestItem.elevation + 1
    const same = bestItem && Math.abs(item.elevation - bestItem.elevation) <= 1
    if (!bestItem || higher || (same && area < bestItem.area)) {
      bestItem = { id: item.id, area, elevation: item.elevation }
    }
  }
  if (bestItem) return { kind: 'furniture', id: bestItem.id }

  for (const stair of Object.values(level.stairs)) {
    if (containsPoint(stairFootprint(stair), point)) return { kind: 'stair', id: stair.id }
  }

  let bestWall: { id: Id; d: number } | null = null
  for (const wall of Object.values(level.walls)) {
    const { start, end } = getWallSegment(level, wall)
    const d = projectOnSegment(point, start, end).distance
    if (d <= wall.thickness / 2 + tolerance / 2 && (!bestWall || d < bestWall.d)) {
      bestWall = { id: wall.id, d }
    }
  }
  if (bestWall) return { kind: 'wall', id: bestWall.id }

  // Rooms are ordered smallest first, so the innermost room wins.
  for (const room of rooms) {
    if (containsPoint(room.face.polygon, point)) return { kind: 'room', id: room.id }
  }
  // Areas drawn later lie on top.
  const areas = Object.values(level.areas)
  for (let i = areas.length - 1; i >= 0; i--) {
    if (containsPoint(areas[i]!.points, point)) return { kind: 'area', id: areas[i]!.id }
  }
  return null
}

/** Walls, openings, furniture, stairs and areas inside a rectangle (marquee selection). */
export function itemsInRect(level: Level, a: Vec2, b: Vec2): Hit[] {
  const minX = Math.min(a.x, b.x)
  const maxX = Math.max(a.x, b.x)
  const minY = Math.min(a.y, b.y)
  const maxY = Math.max(a.y, b.y)
  const inside = (p: Vec2) => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY
  const hits: Hit[] = []
  for (const wall of Object.values(level.walls)) {
    const { start, end } = getWallSegment(level, wall)
    if (inside(start) && inside(end)) hits.push({ kind: 'wall', id: wall.id })
  }
  for (const opening of Object.values(level.openings)) {
    if (level.walls[opening.wallId] && inside(openingFrame(level, opening).center)) {
      hits.push({ kind: 'opening', id: opening.id })
    }
  }
  for (const item of Object.values(level.furniture)) {
    if (inside(item.position)) hits.push({ kind: 'furniture', id: item.id })
  }
  for (const stair of Object.values(level.stairs)) {
    if (inside(stair.position)) hits.push({ kind: 'stair', id: stair.id })
  }
  for (const a of Object.values(level.areas)) {
    if (a.points.every(inside)) hits.push({ kind: 'area', id: a.id })
  }
  return hits
}
