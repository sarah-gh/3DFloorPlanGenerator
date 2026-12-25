/**
 * Stairs as solid steps climbing from the +y end of the flight to its top at -y (stair frame:
 * width along x, length along y), with an optional handrail on both sides.
 */
import * as THREE from 'three'
import type { Stair, Vec2 } from '@/core/model/types'
import { add } from '@/core/geometry/vec2'
import { rotate } from '@/core/furniture/placement'
import { stairSteps } from '@/core/operations/stairs'
import { MeshBuilder, world } from './meshBuilder'

export const STAIR_SLOTS = { steps: 0, railing: 1 } as const

const HANDRAIL_HEIGHT = 90
const POST = 4

/** Geometry of one flight in plan coordinates (cm), climbing `rise` cm. */
export function buildStairGeometry(stair: Stair, rise: number): THREE.BufferGeometry {
  const mb = new MeshBuilder(2)
  const { count, riser } = stairSteps(rise)
  const tread = stair.length / count
  const w = stair.width / 2
  const l = stair.length / 2
  const at = (x: number, y: number): Vec2 => add(stair.position, rotate({ x, y }, stair.rotation))

  for (let i = 0; i < count; i++) {
    const front = l - i * tread
    const back = l - (i + 1) * tread
    const base = [at(-w, back), at(w, back), at(w, front), at(-w, front)]
    mb.prism(base, 0, (i + 1) * riser, STAIR_SLOTS.steps, false)
  }

  if (stair.railing) {
    const inset = POST / 2 + 1
    for (const x of [-w + inset, w - inset]) {
      const nose = (i: number) => l - i * tread - tread / 2
      // A post on every other step, and the rail over the step noses.
      for (let i = 0; i < count; i += 2) {
        const p = at(x, nose(i))
        const h = (i + 1) * riser
        mb.beam(world(p.x, p.y, h), world(p.x, p.y, h + HANDRAIL_HEIGHT), POST, POST, 1)
      }
      const last = count - 1
      const a = at(x, nose(0))
      const b = at(x, nose(last))
      mb.beam(
        world(a.x, a.y, riser + HANDRAIL_HEIGHT),
        world(b.x, b.y, count * riser + HANDRAIL_HEIGHT),
        5,
        4,
        STAIR_SLOTS.railing,
      )
    }
  }
  return mb.build()
}
