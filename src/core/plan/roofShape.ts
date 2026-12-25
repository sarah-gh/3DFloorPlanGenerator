/**
 * Roof shapes as 3D polygons in plan space: x and y as in the plan, z is height (cm).
 *
 * - Flat roofs follow the building outline exactly, grown by the overhang.
 * - Shed roofs are one sloping plane over the outline grown by the overhang, so they fit
 *   any shape.
 * - Gable and hip roofs are built per rectangle. A building whose walls meet at right angles
 *   (L, T, U and other such shapes) is split into rectangles (see `roofParts`), each gets
 *   its own roof with the ridge along its length, and a narrower wing runs just far enough
 *   into the roof it meets to end hidden under it: the two roofs meet in a valley. Other
 *   shapes get one roof over their bounding rectangle.
 */
import type { Roof, Vec2 } from '../model/types'
import { containsPoint, offsetPolygon, signedArea } from '../geometry/polygon'

export interface Point3 {
  x: number
  y: number
  z: number
}

export interface RoofShape {
  /** Roof surfaces (top side), each a planar polygon. */
  surfaces: Point3[][]
  /** Wall infill between the wall tops and the roof (gable ends, shed sides). */
  gables: Point3[][]
  /** For each gable, the horizontal direction it faces (out of the building). */
  gableFacing: Vec2[]
  /** Underside and edges, for flat roofs with thickness. */
  edges: Point3[][]
}

export interface RoofInput {
  /** Outline along the walls' outer faces, clockwise on screen. */
  outline: Vec2[]
  /** Height of the wall tops. */
  baseHeight: number
  roof: Pick<Roof, 'kind' | 'pitch' | 'overhang' | 'thickness' | 'direction'>
}

const EPS = 0.5
const p3 = (x: number, y: number, z: number): Point3 => ({ x, y, z })
const empty = (): RoofShape => ({ surfaces: [], gables: [], gableFacing: [], edges: [] })

export function buildRoofShape({ outline, baseHeight, roof }: RoofInput): RoofShape {
  if (outline.length < 3) return empty()
  const ring = signedArea(outline) > 0 ? outline : [...outline].reverse()
  if (roof.kind === 'flat') return flatRoof(ring, baseHeight, roof)
  if (roof.kind === 'shed') return shedRoof(ring, baseHeight, roof)
  return pitchedRoof(ring, baseHeight, roof)
}

function flatRoof(ring: Vec2[], base: number, roof: RoofInput['roof']): RoofShape {
  const grown = offsetPolygon(ring, roof.overhang)
  const top = base + roof.thickness
  const shape = empty()
  shape.surfaces.push(grown.map((p) => p3(p.x, p.y, top)))
  shape.edges.push([...grown].reverse().map((p) => p3(p.x, p.y, base)))
  grown.forEach((a, i) => {
    const b = grown[(i + 1) % grown.length]!
    shape.edges.push([p3(a.x, a.y, base), p3(b.x, b.y, base), p3(b.x, b.y, top), p3(a.x, a.y, top)])
  })
  return shape
}

/** Unit vectors of a direction in degrees: `u` along it, `v` across it. */
function axes(degrees: number) {
  const rad = (degrees * Math.PI) / 180
  const u = { x: Math.cos(rad), y: Math.sin(rad) }
  return { u, v: { x: -u.y, y: u.x } }
}

/** One plane that rises across the roof direction, from the low wall to the high wall. */
function shedRoof(ring: Vec2[], base: number, roof: RoofInput['roof']): RoofShape {
  const { v } = axes(roof.direction)
  const slope = Math.tan((roof.pitch * Math.PI) / 180)
  const across = (p: Vec2) => p.x * v.x + p.y * v.y
  const low = Math.min(...ring.map(across))
  const z = (p: Vec2) => base + (across(p) - low) * slope
  const shape = empty()
  shape.surfaces.push(offsetPolygon(ring, roof.overhang).map((p) => p3(p.x, p.y, z(p))))
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!
    if (z(a) - base < 0.5 && z(b) - base < 0.5) return // the low side: nothing to fill
    shape.gables.push([
      p3(a.x, a.y, base),
      p3(b.x, b.y, base),
      p3(b.x, b.y, z(b)),
      p3(a.x, a.y, z(a)),
    ])
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
    shape.gableFacing.push({ x: (b.y - a.y) / len, y: -(b.x - a.x) / len })
  })
  return shape
}

/** A rectangle in a roof frame: `u` and `v` ranges, in cm along the frame's axes. */
export interface FrameRect {
  u0: number
  u1: number
  v0: number
  v1: number
}

export interface RoofParts {
  /** Frame direction in degrees: rectangles are aligned with it. */
  angle: number
  rects: FrameRect[]
  /** False when the outline is not made of right angles: `rects` is its bounding box. */
  exact: boolean
}

/**
 * Splits an outline into rectangles for gable and hip roofs. When every edge is parallel
 * or square to the longest one, the outline is covered exactly by a few rectangles that
 * may overlap (an L becomes its two wings, each running through the corner). Otherwise
 * the result is the bounding rectangle along `direction`.
 */
export function roofParts(outline: Vec2[], direction = 0): RoofParts {
  const edges = outline.map((a, i) => {
    const b = outline[(i + 1) % outline.length]!
    return { a, b, len: Math.hypot(b.x - a.x, b.y - a.y) }
  })
  const longest = edges.reduce((m, e) => (e.len > m.len ? e : m), edges[0]!)
  let angle = (Math.atan2(longest.b.y - longest.a.y, longest.b.x - longest.a.x) * 180) / Math.PI
  angle = ((angle % 90) + 90) % 90
  if (angle > 45) angle -= 90
  const square = edges.every((e) => {
    if (e.len < EPS) return true
    const d = (Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x) * 180) / Math.PI - angle
    const off = Math.abs((((d % 90) + 135) % 90) - 45)
    return off < 0.5
  })
  if (!square) {
    const { u, v } = axes(direction)
    const us = outline.map((p) => p.x * u.x + p.y * u.y)
    const vs = outline.map((p) => p.x * v.x + p.y * v.y)
    const box = {
      u0: Math.min(...us),
      u1: Math.max(...us),
      v0: Math.min(...vs),
      v1: Math.max(...vs),
    }
    return { angle: direction, rects: [box], exact: false }
  }

  const { u, v } = axes(angle)
  const pts = outline.map((p) => ({ u: p.x * u.x + p.y * u.y, v: p.x * v.x + p.y * v.y }))
  const coords = (vals: number[]) =>
    [...vals].sort((a, b) => a - b).filter((c, i, all) => i === 0 || c - all[i - 1]! > EPS)
  const us = coords(pts.map((p) => p.u))
  const vs = coords(pts.map((p) => p.v))
  const poly = pts.map((p) => ({ x: p.u, y: p.v }))
  const nu = us.length - 1
  const nv = vs.length - 1
  const inside: boolean[][] = []
  for (let i = 0; i < nu; i++) {
    inside.push([])
    for (let j = 0; j < nv; j++) {
      inside[i]!.push(
        containsPoint(poly, { x: (us[i]! + us[i + 1]!) / 2, y: (vs[j]! + vs[j + 1]!) / 2 }),
      )
    }
  }
  const covered = inside.map((row) => row.map(() => false))
  const cellArea = (i: number, j: number) => (us[i + 1]! - us[i]!) * (vs[j + 1]! - vs[j]!)

  const rects: FrameRect[] = []
  // Greedy: keep taking the rectangle of inside cells that covers the most of what is still
  // uncovered (then the biggest), until the outline is covered.
  for (;;) {
    let best: {
      i0: number
      i1: number
      j0: number
      j1: number
      fresh: number
      total: number
    } | null = null
    for (let i0 = 0; i0 < nu; i0++) {
      for (let j0 = 0; j0 < nv; j0++) {
        if (!inside[i0]![j0]) continue
        let maxJ = nv - 1
        for (let i1 = i0; i1 < nu && inside[i1]![j0]; i1++) {
          let j1 = j0
          while (j1 + 1 <= maxJ && inside[i1]![j1 + 1]) j1++
          maxJ = j1
          let fresh = 0
          let total = 0
          for (let i = i0; i <= i1; i++) {
            for (let j = j0; j <= maxJ; j++) {
              const a = cellArea(i, j)
              total += a
              if (!covered[i]![j]) fresh += a
            }
          }
          if (
            fresh > 0 &&
            (!best ||
              fresh > best.fresh + EPS ||
              (Math.abs(fresh - best.fresh) <= EPS && total > best.total))
          ) {
            best = { i0, i1, j0, j1: maxJ, fresh, total }
          }
        }
      }
    }
    if (!best) break
    for (let i = best.i0; i <= best.i1; i++) {
      for (let j = best.j0; j <= best.j1; j++) covered[i]![j] = true
    }
    rects.push({ u0: us[best.i0]!, u1: us[best.i1 + 1]!, v0: vs[best.j0]!, v1: vs[best.j1 + 1]! })
  }
  return { angle, rects, exact: true }
}

type EndKind = 'open' | 'cut'

/** A rectangle's roof in its own terms: `a` runs along the ridge, `b` across it. */
interface Part {
  a0: number
  a1: number
  b0: number
  b1: number
  /** True when the ridge runs along the frame's u axis. */
  alongU: boolean
  /** Ends that stop inside another roof are cut square and get no gable or hip. */
  ends: [EndKind, EndKind]
}

const span = (r: FrameRect, alongU: boolean) =>
  alongU ? { a0: r.u0, a1: r.u1, b0: r.v0, b1: r.v1 } : { a0: r.v0, a1: r.v1, b0: r.u0, b1: r.u1 }

/**
 * Turns rectangles into roof parts: each ridge runs along its rectangle's length, and a
 * part that ends inside a wider one is cut short, half its own width past the edge of the
 * wider one. From there on the wider roof is at least as high, so the end stays hidden.
 */
function planParts(parts: RoofParts, direction: number): Part[] {
  const turn = (((direction - parts.angle) % 180) + 180) % 180
  const userAlongU = turn < 45 || turn > 135
  const single = parts.rects.length === 1
  const base = parts.rects.map((r) => {
    const du = r.u1 - r.u0
    const dv = r.v1 - r.v0
    const alongU = single || Math.abs(du - dv) < EPS ? userAlongU : du > dv
    return { rect: r, alongU, short: Math.min(du, dv) }
  })
  return base.map((me, index) => {
    const s = span(me.rect, me.alongU)
    const part: Part = { ...s, alongU: me.alongU, ends: ['open', 'open'] }
    const half = (s.b1 - s.b0) / 2
    base.forEach((other, k) => {
      if (k === index) return
      const narrower =
        me.short < other.short - EPS || (Math.abs(me.short - other.short) <= EPS && index > k)
      if (!narrower) return
      const o = span(other.rect, me.alongU)
      // The other rectangle must hold this one's whole width where they meet.
      if (s.b0 < o.b0 - EPS || s.b1 > o.b1 + EPS) return
      const startInside = s.a0 >= o.a0 - EPS && s.a0 <= o.a1 + EPS
      const endInside = s.a1 >= o.a0 - EPS && s.a1 <= o.a1 + EPS
      if (startInside && !endInside) {
        part.a0 = Math.max(part.a0, o.a1 - half)
        part.ends[0] = 'cut'
      } else if (endInside && !startInside) {
        part.a1 = Math.min(part.a1, o.a0 + half)
        part.ends[1] = 'cut'
      }
    })
    return part
  })
}

function pitchedRoof(ring: Vec2[], base: number, roof: RoofInput['roof']): RoofShape {
  const parts = roofParts(ring, roof.direction)
  const { u, v } = axes(parts.angle)
  const slope = Math.tan((roof.pitch * Math.PI) / 180)
  const ov = roof.overhang
  const eaveZ = base - ov * slope
  const shape = empty()
  const pieces: { surfaces: Point3[][]; footprint: Vec2[] }[] = []

  for (const part of planParts(parts, roof.direction)) {
    const own: Point3[][] = []
    const at = (a: number, b: number, z: number) => {
      const [uu, vv] = part.alongU ? [a, b] : [b, a]
      return p3(u.x * uu + v.x * vv, u.y * uu + v.y * vv, z)
    }
    const facing = (sign: number): Vec2 => {
      const d = part.alongU ? u : v
      return { x: d.x * sign, y: d.y * sign }
    }
    const hip = roof.kind === 'hip'
    const ea0 = part.ends[0] === 'cut' ? part.a0 : part.a0 - ov
    const ea1 = part.ends[1] === 'cut' ? part.a1 : part.a1 + ov
    const eb0 = part.b0 - ov
    const eb1 = part.b1 + ov
    const mid = (part.b0 + part.b1) / 2
    const halfDepth = (eb1 - eb0) / 2
    const hipStart = hip && part.ends[0] === 'open'
    const hipEnd = hip && part.ends[1] === 'open'
    // The ridge runs between ra0 and ra1, shortened by half the depth at each hipped end.
    let ra0 = hipStart ? ea0 + halfDepth : ea0
    let ra1 = hipEnd ? ea1 - halfDepth : ea1
    let rz = eaveZ + halfDepth * slope
    if (ra0 > ra1) {
      // Shorter than it is deep: the ridge shrinks to one point.
      const length = ea1 - ea0
      const peak = hipStart && hipEnd ? (ea0 + ea1) / 2 : hipStart ? ea1 : ea0
      ra0 = ra1 = peak
      rz = eaveZ + Math.min(halfDepth, hipStart && hipEnd ? length / 2 : length) * slope
    }
    const r0 = at(ra0, mid, rz)
    const r1 = at(ra1, mid, rz)
    const c00 = at(ea0, eb0, eaveZ)
    const c10 = at(ea1, eb0, eaveZ)
    const c11 = at(ea1, eb1, eaveZ)
    const c01 = at(ea0, eb1, eaveZ)
    own.push(ra0 === ra1 ? [c00, c10, r1] : [c00, c10, r1, r0])
    own.push(ra0 === ra1 ? [c11, c01, r0] : [c11, c01, r0, r1])
    if (hipStart) own.push([c01, c00, r0])
    if (hipEnd) own.push([c10, c11, r1])
    pieces.push({ surfaces: own, footprint: [c00, c10, c11, c01] })
    if (!hip) {
      const ridgeZ = base + ((part.b1 - part.b0) / 2) * slope
      if (part.ends[0] === 'open') {
        shape.gables.push([
          at(part.a0, part.b1, base),
          at(part.a0, part.b0, base),
          at(part.a0, mid, ridgeZ),
        ])
        shape.gableFacing.push(facing(-1))
      }
      if (part.ends[1] === 'open') {
        shape.gables.push([
          at(part.a1, part.b0, base),
          at(part.a1, part.b1, base),
          at(part.a1, mid, ridgeZ),
        ])
        shape.gableFacing.push(facing(1))
      }
    }
  }
  // Where wings meet, keep only the roof on top: each surface loses what lies under
  // another part's roof, so the roofs end in a clean valley instead of running on inside
  // the house or under the other roof's overhang.
  pieces.forEach((piece, i) => {
    for (const surface of piece.surfaces) {
      let kept = [surface]
      pieces.forEach((other, j) => {
        if (j !== i) kept = kept.flatMap((poly) => subtractCovered(poly, other))
      })
      shape.surfaces.push(...kept)
    }
  })
  return shape
}

/** z = a x + b y + c through a planar polygon. */
function planeOf(poly: Point3[]) {
  const [p0, q0, r0] = poly as [Point3, Point3, Point3]
  // Pick the three points spanning the largest triangle, for a stable plane.
  let best = { area: 0, p: p0, q: q0, r: r0 }
  for (let i = 0; i < poly.length; i++) {
    for (let j = i + 1; j < poly.length; j++) {
      for (let k = j + 1; k < poly.length; k++) {
        const [a, b, c] = [poly[i]!, poly[j]!, poly[k]!]
        const area = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y))
        if (area > best.area) best = { area, p: a, q: b, r: c }
      }
    }
  }
  const { p, q, r } = best
  const ux = q.x - p.x,
    uy = q.y - p.y,
    uz = q.z - p.z
  const vx = r.x - p.x,
    vy = r.y - p.y,
    vz = r.z - p.z
  const nx = uy * vz - uz * vy
  const ny = uz * vx - ux * vz
  const nz = ux * vy - uy * vx
  const a = -nx / nz
  const b = -ny / nz
  return { a, b, c: p.z - a * p.x - b * p.y }
}

/** A half-plane h(x, y) = a x + b y + c; "inside" is h < 0. */
interface Half {
  a: number
  b: number
  c: number
}

/** Cuts a convex polygon to the side of `h` where `keepInside` says (h < 0 or h >= 0). */
function clipHalf(poly: Point3[], h: Half, keepInside: boolean): Point3[] {
  const val = (p: Point3) => (h.a * p.x + h.b * p.y + h.c) * (keepInside ? 1 : -1)
  const out: Point3[] = []
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]!
    const vp = val(p)
    const vq = val(q)
    if (vp <= 0) out.push(p)
    if ((vp < 0 && vq > 0) || (vp > 0 && vq < 0)) {
      const t = vp / (vp - vq)
      out.push(p3(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, p.z + (q.z - p.z) * t))
    }
  })
  return out
}

const planArea = (poly: Point3[]) => Math.abs(signedArea(poly.map((p) => ({ x: p.x, y: p.y }))))

/**
 * The parts of a convex roof surface that are not under `other`'s roof. Under it means
 * inside its footprint and below every one of its planes (its roof height is the lowest of
 * its planes), which is a convex region, so the rest splits into convex pieces.
 */
function subtractCovered(
  poly: Point3[],
  other: { surfaces: Point3[][]; footprint: Vec2[] },
): Point3[][] {
  const own = planeOf(poly)
  const halves: Half[] = []
  const f = other.footprint
  const turn = signedArea(f) > 0 ? 1 : -1
  f.forEach((a, i) => {
    const b = f[(i + 1) % f.length]!
    // Outward normal of a ring with positive area is (dy, -dx); inside is h < 0.
    const nx = (b.y - a.y) * turn
    const ny = -(b.x - a.x) * turn
    halves.push({ a: nx, b: ny, c: -(nx * a.x + ny * a.y) })
  })
  for (const s of other.surfaces) {
    const pl = planeOf(s)
    // Below that plane: own z - its z < -tolerance.
    halves.push({ a: own.a - pl.a, b: own.b - pl.b, c: own.c - pl.c + 0.5 })
  }
  const pieces: Point3[][] = []
  let rest = poly
  for (const h of halves) {
    if (rest.length < 3) break
    const outside = clipHalf(rest, h, false)
    if (outside.length >= 3 && planArea(outside) > 1) pieces.push(outside)
    rest = clipHalf(rest, h, true)
  }
  // Whatever is left of `rest` lies under the other roof and is dropped.
  return pieces
}
