/**
 * Shapes of openings: rectangular, arched (a half-round or flatter arch on top of straight
 * sides) or round (a circle or an oval filling the opening's box).
 *
 * Coordinates are in the opening's own frame, in cm: x along the wall from -width/2 to
 * width/2, y up from the opening's bottom edge (the sill) to its top.
 */
import type { Vec2 } from '../model/types'

export type OpeningShape = 'rect' | 'arched' | 'round'

/** Points on a curve. */
const SEGMENTS = 18

/** Rise of an arch: a half circle, unless the opening is too low for one. */
export const archRise = (width: number, height: number) => Math.min(width / 2, height)

/**
 * The outline of an opening, counter-clockwise (y up), starting at the bottom-left corner
 * for rectangles and arches. Every outline of a shape has the same number of points, so two
 * of them (a frame's outside and inside) can be joined point by point.
 */
export function openingOutline(shape: OpeningShape, width: number, height: number): Vec2[] {
  const rx = width / 2
  if (shape === 'round') {
    const ry = height / 2
    return Array.from({ length: SEGMENTS * 2 }, (_, i) => {
      const t = -Math.PI / 2 + (i / (SEGMENTS * 2)) * Math.PI * 2
      return { x: rx * Math.cos(t), y: ry + ry * Math.sin(t) }
    })
  }
  if (shape === 'arched') {
    const rise = archRise(width, height)
    const spring = height - rise
    const arc = Array.from({ length: SEGMENTS + 1 }, (_, i) => {
      const t = (i / SEGMENTS) * Math.PI
      return { x: rx * Math.cos(t), y: spring + rise * Math.sin(t) }
    })
    return [{ x: -rx, y: 0 }, { x: rx, y: 0 }, ...arc]
  }
  return [
    { x: -rx, y: 0 },
    { x: rx, y: 0 },
    { x: rx, y: height },
    { x: -rx, y: height },
  ]
}

/** The opening's bottom and top at a point x across it. */
export interface ProfilePoint {
  x: number
  bottom: number
  top: number
}

/** Bottom and top of the opening at points from its left edge to its right edge. */
export function openingProfile(shape: OpeningShape, width: number, height: number): ProfilePoint[] {
  const rx = width / 2
  if (shape === 'rect') {
    return [
      { x: -rx, bottom: 0, top: height },
      { x: rx, bottom: 0, top: height },
    ]
  }
  const ry = shape === 'round' ? height / 2 : archRise(width, height)
  const base = shape === 'round' ? height / 2 : height - ry
  return Array.from({ length: SEGMENTS + 1 }, (_, i) => {
    const t = Math.PI - (i / SEGMENTS) * Math.PI
    const x = rx * Math.cos(t)
    const dy = ry * Math.sin(t)
    return shape === 'round'
      ? { x, bottom: base - dy, top: base + dy }
      : { x, bottom: 0, top: base + dy }
  })
}
