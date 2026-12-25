/**
 * Wall outlines: the footprint of each thick wall, with corners mitred where walls meet.
 *
 * Used by the 2D editor to draw walls and by the 3D viewer to extrude them.
 */
import { getWallSegment } from '../model/queries'
import type { Id, Level, Vec2, Wall } from '../model/types'
import { add, cross, distance, normalize, perpendicular, scale, sub } from '../geometry/vec2'

export interface WallOutline {
  wallId: Id
  start: Vec2
  end: Vec2
  /** Corners on the wall's left face, at the start and end. */
  startLeft: Vec2
  endLeft: Vec2
  /** Corners on the wall's right face, at the start and end. */
  startRight: Vec2
  endRight: Vec2
  /** Closed footprint polygon: start, startRight, endRight, end, endLeft, startLeft. */
  polygon: Vec2[]
}

interface WallEnd {
  wall: Wall
  atStart: boolean
  /** Direction pointing away from the node, along the wall. */
  dir: Vec2
  angle: number
}

/** Intersection of the lines p + t·r and q + u·s, or null if they are parallel. */
function lineIntersection(p: Vec2, r: Vec2, q: Vec2, s: Vec2): Vec2 | null {
  const denom = cross(r, s)
  if (Math.abs(denom) < 1e-9) return null
  const t = cross(sub(q, p), s) / denom
  return add(p, scale(r, t))
}

/** Miters longer than this many wall thicknesses are cut back (very sharp angles). */
const MAX_MITER = 3

export function computeWallOutlines(level: Level): Map<Id, WallOutline> {
  const endsByNode = new Map<Id, WallEnd[]>()
  for (const wall of Object.values(level.walls)) {
    const { start, end } = getWallSegment(level, wall)
    const d = normalize(sub(end, start))
    for (const atStart of [true, false]) {
      const dir = atStart ? d : scale(d, -1)
      const nodeId = atStart ? wall.startNodeId : wall.endNodeId
      const list = endsByNode.get(nodeId) ?? []
      list.push({ wall, atStart, dir, angle: Math.atan2(dir.y, dir.x) })
      endsByNode.set(nodeId, list)
    }
  }

  // Corners of each wall end, keyed "wallId:start" / "wallId:end", in the wall's own frame.
  const corners = new Map<string, { left: Vec2; right: Vec2 }>()

  for (const [nodeId, ends] of endsByNode) {
    const node = level.nodes[nodeId]!.position
    ends.sort((a, b) => a.angle - b.angle)

    // For each end, its "out-left" and "out-right" corners relative to its outgoing direction.
    const outLeft: Vec2[] = []
    const outRight: Vec2[] = []
    ends.forEach((e) => {
      const n = perpendicular(e.dir)
      outLeft.push(add(node, scale(n, e.wall.thickness / 2)))
      outRight.push(add(node, scale(n, -e.wall.thickness / 2)))
    })

    if (ends.length > 1) {
      for (let i = 0; i < ends.length; i++) {
        const a = ends[i]!
        const j = (i + 1) % ends.length
        const b = ends[j]!
        // Between a and its next end b (clockwise on screen): a's right face meets b's left face.
        const pa = add(node, scale(perpendicular(a.dir), -a.wall.thickness / 2))
        const pb = add(node, scale(perpendicular(b.dir), b.wall.thickness / 2))
        const hit = lineIntersection(pa, a.dir, pb, b.dir)
        const limit = MAX_MITER * Math.max(a.wall.thickness, b.wall.thickness)
        if (hit && distance(hit, node) <= limit) {
          outRight[i] = hit
          outLeft[j] = hit
        }
      }
    }

    ends.forEach((e, i) => {
      // At the start node the outgoing direction is the wall's direction; at the end it is
      // reversed, so the wall's left face is the outgoing right side.
      const left = e.atStart ? outLeft[i]! : outRight[i]!
      const right = e.atStart ? outRight[i]! : outLeft[i]!
      corners.set(`${e.wall.id}:${e.atStart ? 'start' : 'end'}`, { left, right })
    })
  }

  const outlines = new Map<Id, WallOutline>()
  for (const wall of Object.values(level.walls)) {
    const { start, end } = getWallSegment(level, wall)
    const s = corners.get(`${wall.id}:start`)!
    const e = corners.get(`${wall.id}:end`)!
    outlines.set(wall.id, {
      wallId: wall.id,
      start,
      end,
      startLeft: s.left,
      startRight: s.right,
      endLeft: e.left,
      endRight: e.right,
      polygon: [start, s.right, e.right, end, e.left, s.left],
    })
  }
  return outlines
}
