/**
 * Geometry of one wall: both faces with holes for its openings, the reveals inside each
 * opening, the top, and end caps where the wall ends freely.
 *
 * Faces are split into vertical strips at the opening edges, so holes need no CSG: a strip
 * under an opening is a quad below the sill plus a quad above the lintel. Arched and round
 * openings are split into narrow strips along their curve (see core/openings/shape.ts).
 *
 * Material slots: 0 = left face, 1 = right face, 2 = top, reveals and end caps.
 */
import * as THREE from 'three'
import type { Opening, Vec2, Wall } from '@/core/model/types'
import type { WallOutline } from '@/core/plan/wallOutline'
import { dot, normalize, perpendicular, sub } from '@/core/geometry/vec2'
import { getOpeningStyle } from '@/core/openings/styles'
import { openingProfile } from '@/core/openings/shape'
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

/** An opening's hole: its bottom and top at points along the wall, from end `a` to end `b`. */
interface Hole {
  a: number
  b: number
  profile: { u: number; bottom: number; top: number }[]
  /** Whether it reaches the top of the wall. */
  open: boolean
}

/** Bottom and top of a hole at `u`, between two of its profile points. */
function holeAt(hole: Hole, u: number): { bottom: number; top: number } {
  const p = hole.profile
  for (let i = 0; i + 1 < p.length; i++) {
    const s = p[i]!
    const e = p[i + 1]!
    if (u >= s.u - 1e-6 && u <= e.u + 1e-6) {
      const t = e.u - s.u < 1e-9 ? 0 : (u - s.u) / (e.u - s.u)
      return { bottom: s.bottom + (e.bottom - s.bottom) * t, top: s.top + (e.top - s.top) * t }
    }
  }
  return { bottom: 0, top: 0 }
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
    .filter((o) => o.sillHeight < H && o.height > 0)
    .map((o) => {
      const shape = getOpeningStyle(o.catalogId, o.kind).shape
      const profile = openingProfile(shape, o.width, o.height).map((p) => ({
        u: o.offset + p.x,
        bottom: Math.min(o.sillHeight + p.bottom, H),
        top: Math.min(o.sillHeight + p.top, H),
      }))
      return {
        a: o.offset - o.width / 2,
        b: o.offset + o.width / 2,
        profile,
        open: shape === 'rect' && o.sillHeight + o.height >= H - 1e-6,
      }
    })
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
    for (const h of holes) for (const p of h.profile) breaks.push(p.u)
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
      // Spans of solid wall in this strip, with their heights at both ends.
      type Span = [number, number, number, number]
      let spans: Span[] = [[0, 0, H, H]]
      if (hole) {
        const ha = holeAt(hole, ua)
        const hb = holeAt(hole, ub)
        spans = [
          [0, 0, ha.bottom, hb.bottom],
          [ha.top, hb.top, H, H],
        ]
      }
      for (const [a0, b0, a1, b1] of spans) {
        if (a1 - a0 < 1e-6 && b1 - b0 < 1e-6) continue
        mb.quad(
          world(pa.x, pa.y, a0),
          world(pb.x, pb.y, b0),
          world(pb.x, pb.y, b1),
          world(pa.x, pa.y, a1),
          face.normal,
          face.slot,
        )
      }
    }
  }

  // Top, minus the parts where an opening reaches the top.
  const topGaps = holes.filter((h) => h.open)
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

  // Reveals: the inner surfaces of each opening, following its outline.
  for (const h of holes) {
    const first = h.profile[0]!
    const last = h.profile[h.profile.length - 1]!
    const side = (p: { u: number; bottom: number; top: number }, normal: THREE.Vector3) => {
      if (p.top - p.bottom < 1e-6) return
      const l = at(p.u, 1)
      const r = at(p.u, -1)
      mb.quad(
        world(l.x, l.y, p.bottom),
        world(r.x, r.y, p.bottom),
        world(r.x, r.y, p.top),
        world(l.x, l.y, p.top),
        normal,
        WALL_SLOTS.trim,
      )
    }
    side(first, along)
    side(last, along.clone().negate())
    for (let i = 0; i + 1 < h.profile.length; i++) {
      const p = h.profile[i]!
      const q = h.profile[i + 1]!
      const du = q.u - p.u
      const lp = at(p.u, 1)
      const rp = at(p.u, -1)
      const lq = at(q.u, 1)
      const rq = at(q.u, -1)
      // The head (facing down into the opening), unless it reaches the top of the wall.
      if (!h.open && p.top < H - 1e-6) {
        const dv = q.top - p.top
        const n = along.clone().multiplyScalar(dv).addScaledVector(up, -du).normalize()
        mb.quad(
          world(lp.x, lp.y, p.top),
          world(lq.x, lq.y, q.top),
          world(rq.x, rq.y, q.top),
          world(rp.x, rp.y, p.top),
          n,
          WALL_SLOTS.trim,
        )
      }
      // The sill (facing up), unless it is the floor.
      if (p.bottom > 1e-6 || q.bottom > 1e-6) {
        const dv = q.bottom - p.bottom
        const n = along.clone().multiplyScalar(-dv).addScaledVector(up, du).normalize()
        mb.quad(
          world(lp.x, lp.y, p.bottom),
          world(lq.x, lq.y, q.bottom),
          world(rq.x, rq.y, q.bottom),
          world(rp.x, rp.y, p.bottom),
          n,
          WALL_SLOTS.trim,
        )
      }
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
