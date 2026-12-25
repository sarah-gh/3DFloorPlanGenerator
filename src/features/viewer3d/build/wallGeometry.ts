/**
 * Geometry of one wall: both faces with holes for its openings, the reveals inside each
 * opening, the top, and end caps where the wall ends freely.
 *
 * Faces are split into vertical strips at the opening edges, so holes need no CSG: a strip
 * under an opening is a quad below the sill plus a quad above the lintel.
 *
 * Material slots: 0 = left face, 1 = right face, 2 = top, reveals and end caps.
 */
import * as THREE from 'three'
import type { Opening, Vec2, Wall } from '@/core/model/types'
import type { WallOutline } from '@/core/plan/wallOutline'
import { dot, normalize, perpendicular, sub } from '@/core/geometry/vec2'
import { MeshBuilder, world } from './meshBuilder'

export const WALL_SLOTS = { left: 0, right: 1, trim: 2 } as const

export interface WallGeometryInput {
  wall: Wall
  outline: WallOutline
  openings: readonly Opening[]
  /** Height to build to: the wall's height, or the cut-down height in cutaway views. */
  height: number
  freeStart: boolean
  freeEnd: boolean
}

interface Hole {
  a: number
  b: number
  bottom: number
  top: number
}

/** Keeps the part of a polygon with lo <= u(p) <= hi (u = position along the wall). */
function clipByU(poly: Vec2[], u: (p: Vec2) => number, lo: number, hi: number): Vec2[] {
  const clip = (pts: Vec2[], keep: (p: Vec2) => number) => {
    const out: Vec2[] = []
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length]!
      const fp = keep(p)
      const fq = keep(q)
      if (fp >= 0) out.push(p)
      if (fp >= 0 !== fq >= 0) {
        const t = fp / (fp - fq)
        out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t })
      }
    })
    return out
  }
  return clip(
    clip(poly, (p) => u(p) - lo),
    (p) => hi - u(p),
  )
}

export function buildWallGeometry(input: WallGeometryInput): THREE.BufferGeometry {
  const { wall, outline, height: H } = input
  const mb = new MeshBuilder(3)
  const start = outline.start
  const d = normalize(sub(outline.end, start))
  const n = perpendicular(d)
  const half = wall.thickness / 2
  const u = (p: Vec2) => dot(sub(p, start), d)

  const at = (uu: number, side: number) => ({
    x: start.x + d.x * uu + n.x * half * side,
    y: start.y + d.y * uu + n.y * half * side,
  })
  const nLeft = new THREE.Vector3(n.x, 0, n.y)
  const nRight = nLeft.clone().negate()
  const along = new THREE.Vector3(d.x, 0, d.y)
  const up = new THREE.Vector3(0, 1, 0)

  const holes: Hole[] = input.openings
    .map((o) => ({
      a: o.offset - o.width / 2,
      b: o.offset + o.width / 2,
      bottom: o.sillHeight,
      top: Math.min(o.sillHeight + o.height, H),
    }))
    .filter((h) => h.bottom < H && h.top > h.bottom)
    .sort((p, q) => p.a - q.a)

  // Faces, strip by strip.
  const faces = [
    {
      side: 1,
      slot: WALL_SLOTS.left,
      normal: nLeft,
      u0: u(outline.startLeft),
      u1: u(outline.endLeft),
    },
    {
      side: -1,
      slot: WALL_SLOTS.right,
      normal: nRight,
      u0: u(outline.startRight),
      u1: u(outline.endRight),
    },
  ]
  for (const face of faces) {
    const breaks = [face.u0, face.u1]
    for (const h of holes) breaks.push(h.a, h.b)
    const cuts = [...new Set(breaks.filter((b) => b >= face.u0 && b <= face.u1))].sort(
      (p, q) => p - q,
    )
    for (let i = 0; i + 1 < cuts.length; i++) {
      const ua = cuts[i]!
      const ub = cuts[i + 1]!
      if (ub - ua < 1e-6) continue
      const mid = (ua + ub) / 2
      const hole = holes.find((h) => mid > h.a && mid < h.b)
      const pa = at(ua, face.side)
      const pb = at(ub, face.side)
      const spans: [number, number][] = hole
        ? [
            [0, hole.bottom],
            [hole.top, H],
          ]
        : [[0, H]]
      for (const [v0, v1] of spans) {
        if (v1 - v0 < 1e-6) continue
        mb.quad(
          world(pa.x, pa.y, v0),
          world(pb.x, pb.y, v0),
          world(pb.x, pb.y, v1),
          world(pa.x, pa.y, v1),
          face.normal,
          face.slot,
        )
      }
    }
  }

  // Top, minus the parts where an opening reaches the top.
  const topGaps = holes.filter((h) => h.top >= H - 1e-6)
  const lo = Math.min(...outline.polygon.map(u)) - 1
  const hi = Math.max(...outline.polygon.map(u)) + 1
  const ranges: [number, number][] = []
  let cursor = lo
  for (const g of topGaps) {
    ranges.push([cursor, g.a])
    cursor = g.b
  }
  ranges.push([cursor, hi])
  for (const [r0, r1] of ranges) {
    if (r1 - r0 < 1e-6) continue
    const piece = clipByU(outline.polygon, u, r0, r1)
    if (piece.length >= 3)
      mb.polygon(
        piece.map((p) => world(p.x, p.y, H)),
        up,
        WALL_SLOTS.trim,
      )
  }

  // Reveals: the inner surfaces of each opening.
  for (const h of holes) {
    const la = at(h.a, 1)
    const ra = at(h.a, -1)
    const lb = at(h.b, 1)
    const rb = at(h.b, -1)
    mb.quad(
      world(la.x, la.y, h.bottom),
      world(ra.x, ra.y, h.bottom),
      world(ra.x, ra.y, h.top),
      world(la.x, la.y, h.top),
      along,
      WALL_SLOTS.trim,
    )
    mb.quad(
      world(lb.x, lb.y, h.bottom),
      world(rb.x, rb.y, h.bottom),
      world(rb.x, rb.y, h.top),
      world(lb.x, lb.y, h.top),
      along.clone().negate(),
      WALL_SLOTS.trim,
    )
    if (h.top < H) {
      mb.quad(
        world(la.x, la.y, h.top),
        world(lb.x, lb.y, h.top),
        world(rb.x, rb.y, h.top),
        world(ra.x, ra.y, h.top),
        up.clone().negate(),
        WALL_SLOTS.trim,
      )
    }
    if (h.bottom > 0) {
      mb.quad(
        world(la.x, la.y, h.bottom),
        world(lb.x, lb.y, h.bottom),
        world(rb.x, rb.y, h.bottom),
        world(ra.x, ra.y, h.bottom),
        up,
        WALL_SLOTS.trim,
      )
    }
  }

  // End caps where the wall does not join another wall.
  const cap = (l: Vec2, r: Vec2, normal: THREE.Vector3) =>
    mb.quad(
      world(l.x, l.y, 0),
      world(r.x, r.y, 0),
      world(r.x, r.y, H),
      world(l.x, l.y, H),
      normal,
      WALL_SLOTS.trim,
    )
  if (input.freeStart) cap(outline.startLeft, outline.startRight, along.clone().negate())
  if (input.freeEnd) cap(outline.endLeft, outline.endRight, along)

  return mb.build()
}
