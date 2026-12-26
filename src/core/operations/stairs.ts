import { add } from '../geometry/vec2'
import { rotate, normalizeAngle } from '../furniture/placement'
import { createId } from '../model/factory'
import type { Id, Level, Stair, StairShape, SurfaceFinish, Vec2 } from '../model/types'

export const STAIR_DEFAULTS = {
  width: 100,
  length: 320,
  shape: 'straight' as StairShape,
  turn: 'right' as 'left' | 'right',
  length2: 200,
}
/** Sizes an L-shaped stair starts with: about 26 cm treads for a 2.7 m storey. */
export const L_STAIR_DEFAULTS = { length: 280, length2: 180 } as const
/** Comfortable depth of a step, in cm. */
export const COMFORTABLE_TREAD = 26
/** Tallest comfortable step, in cm. */
export const MAX_RISER = 18
export const STAIR_FINISH: SurfaceFinish = { materialId: 'wood-planks', color: '#ffffff' }

/** Number of steps and the height of each for a flight that climbs `rise` cm. */
export function stairSteps(rise: number): { count: number; riser: number } {
  const count = Math.max(1, Math.ceil(rise / MAX_RISER))
  return { count, riser: rise / count }
}

type StairGeometry = Pick<
  Stair,
  'position' | 'rotation' | 'width' | 'length' | 'shape' | 'turn' | 'length2'
>

/** One step (or the landing) seen from above, and the height of its top. */
export interface Tread {
  quad: Vec2[]
  height: number
  landing: boolean
}

/** How far handrails sit inside the edge of the steps. */
const RAIL_INSET = 3

/** A point along a handrail line, at the height of the step under it. */
export interface RailPoint {
  at: Vec2
  height: number
}

export interface StairLayout {
  /** Outline seen from above, clockwise on screen. */
  footprint: Vec2[]
  /** From the bottom step up; the last one is level with the floor above. */
  treads: Tread[]
  /** The two sides of the stairs, each from the bottom up. */
  rails: RailPoint[][]
  /** The walking line, from the bottom step to the top. */
  path: Vec2[]
}

/**
 * Where every step of a stair goes, in plan coordinates.
 *
 * In the stair's own frame it climbs toward -y. A straight flight spans its length; an
 * L-shaped one climbs `length` (its last `width` is the landing), turns, and climbs `length2`
 * more. The frame is centered on the bounding box, then rotated and moved to `position`.
 */
export function stairLayout(stair: StairGeometry, rise: number): StairLayout {
  const { count, riser } = stairSteps(rise)
  const W = stair.width
  const L1 = stair.length
  const local: StairLayout =
    stair.shape === 'l'
      ? lLayout(W, L1, stair.length2 ?? STAIR_DEFAULTS.length2, count, riser)
      : straightLayout(W, L1, count, riser)
  const mirror = stair.shape === 'l' && stair.turn === 'left'
  const place = (p: Vec2): Vec2 =>
    add(stair.position, rotate({ x: mirror ? -p.x : p.x, y: p.y }, stair.rotation))
  // Mirroring flips the winding; reverse to keep outlines clockwise on screen.
  const ring = (list: Vec2[]) => (mirror ? [...list].reverse() : list).map(place)
  return {
    footprint: ring(local.footprint),
    treads: local.treads.map((t) => ({ ...t, quad: ring(t.quad) })),
    rails: local.rails.map((r) => r.map((p) => ({ at: place(p.at), height: p.height }))),
    path: local.path.map(place),
  }
}

const rect = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [
  { x: x0, y: y0 },
  { x: x1, y: y0 },
  { x: x1, y: y1 },
  { x: x0, y: y1 },
]

function straightLayout(W: number, L: number, count: number, riser: number): StairLayout {
  const w = W / 2
  const l = L / 2
  const t = L / count
  const treads: Tread[] = []
  for (let i = 0; i < count; i++) {
    treads.push({
      quad: rect(-w, l - (i + 1) * t, w, l - i * t),
      height: (i + 1) * riser,
      landing: false,
    })
  }
  const side = (x: number) =>
    treads.map((_, i) => ({ at: { x, y: l - i * t - t / 2 }, height: (i + 1) * riser }))
  return {
    footprint: rect(-w, -l, w, l),
    treads,
    rails: [side(-w + RAIL_INSET), side(w - RAIL_INSET)],
    path: [
      { x: 0, y: l },
      { x: 0, y: -l },
    ],
  }
}

/** An L that turns right: up along -y, a landing, then along +x. Centered afterwards. */
function lLayout(W: number, L1: number, L2: number, count: number, riser: number): StairLayout {
  const run1 = Math.max(0, L1 - W)
  const run2 = Math.max(0, L2)
  // Steps other than the landing, shared out between the two flights by their runs.
  const steps = count - 1
  let first = steps > 1 ? Math.round((steps * run1) / Math.max(1, run1 + run2)) : steps
  if (steps > 1) first = Math.min(steps - 1, Math.max(1, first))
  const second = steps - first
  const t1 = first ? run1 / first : 0
  const t2 = second ? run2 / second : 0
  const top = -L1 // the far edge of the landing
  const turnY = -run1 // where the first flight meets the landing
  const treads: Tread[] = []
  for (let i = 0; i < first; i++) {
    treads.push({
      quad: rect(0, -(i + 1) * t1, W, -i * t1),
      height: (i + 1) * riser,
      landing: false,
    })
  }
  const landingHeight = (first + 1) * riser
  treads.push({ quad: rect(0, top, W, turnY), height: landingHeight, landing: true })
  for (let j = 0; j < second; j++) {
    treads.push({
      quad: rect(W + j * t2, top, W + (j + 1) * t2, turnY),
      height: (first + 2 + j) * riser,
      landing: false,
    })
  }

  // Each handrail runs up the first flight, round the landing, and up the second.
  const side = (x: number, y: number, corner: Vec2): RailPoint[] => [
    ...Array.from({ length: first }, (_, i) => ({
      at: { x, y: -i * t1 - t1 / 2 },
      height: (i + 1) * riser,
    })),
    { at: corner, height: landingHeight },
    ...Array.from({ length: second }, (_, j) => ({
      at: { x: W + j * t2 + t2 / 2, y },
      height: (first + 2 + j) * riser,
    })),
  ]
  const n = RAIL_INSET
  const outer = side(n, top + n, { x: n, y: top + n })
  const inner = side(W - n, turnY - n, { x: W - n, y: turnY - n })

  const footprint: Vec2[] = [
    { x: 0, y: top },
    { x: W + run2, y: top },
    { x: W + run2, y: turnY },
    { x: W, y: turnY },
    { x: W, y: 0 },
    { x: 0, y: 0 },
  ]
  const mid = turnY - W / 2
  const local: StairLayout = {
    footprint,
    treads,
    rails: [outer, inner],
    path: [
      { x: W / 2, y: 0 },
      { x: W / 2, y: mid },
      { x: W + run2, y: mid },
    ],
  }
  // Center on the bounding box.
  const c = { x: (W + run2) / 2, y: top / 2 }
  const shift = (p: Vec2): Vec2 => ({ x: p.x - c.x, y: p.y - c.y })
  return {
    footprint: local.footprint.map(shift),
    treads: local.treads.map((t) => ({ ...t, quad: t.quad.map(shift) })),
    rails: local.rails.map((r) => r.map((p) => ({ ...p, at: shift(p.at) }))),
    path: local.path.map(shift),
  }
}

/** Outline of the stairs seen from above, clockwise on screen. */
export function stairFootprint(stair: StairGeometry): Vec2[] {
  // The outline doesn't depend on the number of steps.
  return stairLayout(stair, MAX_RISER).footprint
}

/** Depth of the steps outside the landing. */
export function treadDepth(stair: StairGeometry, rise: number): number {
  const steps = stairLayout(stair, rise).treads.filter((t) => !t.landing)
  if (!steps.length) return 0
  const t = steps.map((s) => {
    const [a, b, , d] = s.quad as [Vec2, Vec2, Vec2, Vec2]
    return Math.min(Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(d.x - a.x, d.y - a.y))
  })
  return Math.min(...t)
}

/** Lengths that give comfortable steps for `rise` (and keep the stair's width). */
export function comfortableLengths(
  stair: Pick<Stair, 'width' | 'shape'>,
  rise: number,
): { length: number; length2: number } {
  const { count } = stairSteps(rise)
  if (stair.shape !== 'l') {
    return { length: Math.round((count - 1) * COMFORTABLE_TREAD), length2: STAIR_DEFAULTS.length2 }
  }
  const run = (count - 1) * COMFORTABLE_TREAD
  const run1 = Math.round(run / 2 / 10) * 10
  return { length: stair.width + run1, length2: Math.round(run - run1) }
}

export function addStair(
  level: Level,
  position: Vec2,
  rotation = 0,
  options: Partial<Pick<Stair, 'width' | 'length' | 'shape' | 'turn' | 'length2'>> = {},
): Id {
  const id = createId('stair')
  const o = { ...STAIR_DEFAULTS, ...options }
  level.stairs[id] = {
    id,
    position: { ...position },
    rotation: normalizeAngle(rotation),
    width: o.width,
    length: o.length,
    railing: true,
    finish: { ...STAIR_FINISH },
  }
  if (o.shape === 'l')
    Object.assign(level.stairs[id], { shape: 'l', turn: o.turn, length2: o.length2 })
  return id
}

export type StairPatch = Partial<Omit<Stair, 'id'>>

export function updateStair(level: Level, id: Id, patch: StairPatch): void {
  const stair = level.stairs[id]
  if (!stair) throw new Error(`Stair ${id} not found`)
  Object.assign(stair, patch)
  stair.rotation = normalizeAngle(stair.rotation)
  stair.width = Math.max(50, stair.width)
  stair.length = Math.max(60, stair.length)
  if (stair.shape === 'l') {
    // The first flight needs room for its landing and at least one step.
    stair.length = Math.max(stair.width + 25, stair.length)
    stair.length2 = Math.max(25, stair.length2 ?? STAIR_DEFAULTS.length2)
    stair.turn ??= 'right'
  }
}

export function moveStair(level: Level, id: Id, to: Vec2): void {
  const stair = level.stairs[id]
  if (!stair) throw new Error(`Stair ${id} not found`)
  stair.position = { ...to }
}
