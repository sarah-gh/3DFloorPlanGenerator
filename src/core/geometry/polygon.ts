import type { Vec2 } from '../model/types'

/** Signed area (shoelace). Positive when the points run clockwise on screen (y down). */
export function signedArea(points: readonly Vec2[]): number {
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!
    const b = points[(i + 1) % points.length]!
    sum += a.x * b.y - b.x * a.y
  }
  return sum / 2
}

export const area = (points: readonly Vec2[]): number => Math.abs(signedArea(points))

export function centroid(points: readonly Vec2[]): Vec2 {
  const a = signedArea(points)
  if (Math.abs(a) < 1e-9) {
    const n = points.length || 1
    return {
      x: points.reduce((s, p) => s + p.x, 0) / n,
      y: points.reduce((s, p) => s + p.y, 0) / n,
    }
  }
  let cx = 0
  let cy = 0
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!
    const q = points[(i + 1) % points.length]!
    const f = p.x * q.y - q.x * p.y
    cx += (p.x + q.x) * f
    cy += (p.y + q.y) * f
  }
  return { x: cx / (6 * a), y: cy / (6 * a) }
}

/** Even-odd ray casting test. */
export function containsPoint(points: readonly Vec2[], p: Vec2): boolean {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i]!
    const b = points[j]!
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside
    }
  }
  return inside
}

/**
 * Grows a polygon by `d` (shrinks for negative `d`), mitring the corners.
 * Expects points running clockwise on screen (positive signedArea), like room faces.
 */
export function offsetPolygon(points: readonly Vec2[], d: number): Vec2[] {
  const n = points.length
  const lines = points.map((a, i) => {
    const b = points[(i + 1) % n]!
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const dir = { x: (b.x - a.x) / len, y: (b.y - a.y) / len }
    // Outward is the left side of each edge for clockwise-on-screen polygons.
    const normal = { x: dir.y, y: -dir.x }
    return { p: { x: a.x + normal.x * d, y: a.y + normal.y * d }, dir }
  })
  return lines.map((cur, i) => {
    const prev = lines[(i - 1 + n) % n]!
    const denom = prev.dir.x * cur.dir.y - prev.dir.y * cur.dir.x
    if (Math.abs(denom) < 1e-9) return cur.p
    const dx = cur.p.x - prev.p.x
    const dy = cur.p.y - prev.p.y
    const t = (dx * cur.dir.y - dy * cur.dir.x) / denom
    return { x: prev.p.x + prev.dir.x * t, y: prev.p.y + prev.dir.y * t }
  })
}
