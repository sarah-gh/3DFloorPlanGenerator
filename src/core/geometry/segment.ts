import type { Vec2 } from '../model/types'
import { EPSILON, dot, distance, lerp, sub } from './vec2'

export interface SegmentProjection {
  /** Closest point on the segment. */
  point: Vec2
  /** Position along the segment, 0 at `a`, 1 at `b`, clamped. */
  t: number
  distance: number
}

export function projectOnSegment(p: Vec2, a: Vec2, b: Vec2): SegmentProjection {
  const ab = sub(b, a)
  const lenSq = dot(ab, ab)
  const t = lenSq < EPSILON ? 0 : Math.min(1, Math.max(0, dot(sub(p, a), ab) / lenSq))
  const point = lerp(a, b, t)
  return { point, t, distance: distance(p, point) }
}

/** Intersection point of segments ab and cd, or null if they do not cross. */
export function segmentIntersection(a: Vec2, b: Vec2, c: Vec2, d: Vec2): Vec2 | null {
  const r = sub(b, a)
  const s = sub(d, c)
  const denom = r.x * s.y - r.y * s.x
  if (Math.abs(denom) < EPSILON) return null
  const ac = sub(c, a)
  const t = (ac.x * s.y - ac.y * s.x) / denom
  const u = (ac.x * r.y - ac.y * r.x) / denom
  if (t < -EPSILON || t > 1 + EPSILON || u < -EPSILON || u > 1 + EPSILON) return null
  return lerp(a, b, t)
}
