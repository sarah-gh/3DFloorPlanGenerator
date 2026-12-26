/**
 * Stairs as solid steps, straight or L-shaped with a landing, with an optional handrail on
 * both sides. Where each step goes comes from core/operations/stairs.ts.
 */
import * as THREE from 'three'
import type { Stair } from '@/core/model/types'
import { stairLayout } from '@/core/operations/stairs'
import { MeshBuilder, world } from './meshBuilder'

export const STAIR_SLOTS = { steps: 0, railing: 1 } as const

const HANDRAIL_HEIGHT = 90
const POST = 4

/** Geometry of the stairs in plan coordinates (cm), climbing `rise` cm. */
export function buildStairGeometry(stair: Stair, rise: number): THREE.BufferGeometry {
  const mb = new MeshBuilder(2)
  const layout = stairLayout(stair, rise)

  for (const t of layout.treads) mb.prism(t.quad, 0, t.height, STAIR_SLOTS.steps, false)

  if (stair.railing) {
    for (const side of layout.rails) {
      const points = side.map((r) => world(r.at.x, r.at.y, r.height + HANDRAIL_HEIGHT))
      // A post on every other step and at the landing corner, and the rail over them.
      side.forEach((r, i) => {
        if (i % 2 !== 0 && i !== side.length - 1) return
        mb.beam(world(r.at.x, r.at.y, r.height), points[i]!, POST, POST, STAIR_SLOTS.railing)
      })
      for (let i = 0; i + 1 < points.length; i++) {
        mb.beam(points[i]!, points[i + 1]!, 5, 4, STAIR_SLOTS.railing)
      }
    }
  }
  return mb.build()
}
