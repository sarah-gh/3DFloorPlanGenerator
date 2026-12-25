import { add } from '../geometry/vec2'
import { rotate, normalizeAngle } from '../furniture/placement'
import { createId } from '../model/factory'
import type { Id, Level, Stair, SurfaceFinish, Vec2 } from '../model/types'

export const STAIR_DEFAULTS = { width: 100, length: 320 } as const
/** Tallest comfortable step, in cm. */
export const MAX_RISER = 18
export const STAIR_FINISH: SurfaceFinish = { materialId: 'wood-planks', color: '#ffffff' }

/** Number of steps and the height of each for a flight that climbs `rise` cm. */
export function stairSteps(rise: number): { count: number; riser: number } {
  const count = Math.max(1, Math.ceil(rise / MAX_RISER))
  return { count, riser: rise / count }
}

/** Corners of a flight's footprint, from its top-left corner, clockwise on screen. */
export function stairFootprint(
  stair: Pick<Stair, 'position' | 'rotation' | 'width' | 'length'>,
): Vec2[] {
  const w = stair.width / 2
  const l = stair.length / 2
  return [
    { x: -w, y: -l },
    { x: w, y: -l },
    { x: w, y: l },
    { x: -w, y: l },
  ].map((c) => add(stair.position, rotate(c, stair.rotation)))
}

export function addStair(
  level: Level,
  position: Vec2,
  rotation = 0,
  size: { width: number; length: number } = STAIR_DEFAULTS,
): Id {
  const id = createId('stair')
  level.stairs[id] = {
    id,
    position: { ...position },
    rotation: normalizeAngle(rotation),
    width: size.width,
    length: size.length,
    railing: true,
    finish: { ...STAIR_FINISH },
  }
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
}

export function moveStair(level: Level, id: Id, to: Vec2): void {
  const stair = level.stairs[id]
  if (!stair) throw new Error(`Stair ${id} not found`)
  stair.position = { ...to }
}
