import type { Vec2 } from '@/core/model/types'

/** SVG `points` attribute for a polygon. */
export const pointsAttr = (points: readonly Vec2[]) => points.map((p) => `${p.x},${p.y}`).join(' ')

/** Rotation in degrees that keeps text along a→b readable (never upside down). */
export function readableAngle(a: Vec2, b: Vec2): number {
  let deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  if (deg > 90) deg -= 180
  if (deg < -90) deg += 180
  return deg
}
