import type { Vec2 } from '../model/types'

export const EPSILON = 1e-6

export const vec = (x: number, y: number): Vec2 => ({ x, y })
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y })
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y })
export const scale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, y: a.y * s })
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y
export const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x
export const length = (a: Vec2): number => Math.hypot(a.x, a.y)
export const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y)
export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
})

export function normalize(a: Vec2): Vec2 {
  const len = length(a)
  return len < EPSILON ? { x: 0, y: 0 } : { x: a.x / len, y: a.y / len }
}

/** Left-hand perpendicular in plan space (y down): rotates the vector 90° counter-clockwise on screen. */
export const perpendicular = (a: Vec2): Vec2 => ({ x: a.y, y: -a.x })

/** Angle of the vector in degrees, 0 = +x, measured clockwise on screen (y down). */
export const angleDeg = (a: Vec2): number => (Math.atan2(a.y, a.x) * 180) / Math.PI

export function fromAngleDeg(deg: number, len = 1): Vec2 {
  const rad = (deg * Math.PI) / 180
  return { x: Math.cos(rad) * len, y: Math.sin(rad) * len }
}

export const equals = (a: Vec2, b: Vec2, tolerance = EPSILON): boolean =>
  Math.abs(a.x - b.x) <= tolerance && Math.abs(a.y - b.y) <= tolerance
