/** Garden fences: posts, two rails and pickets along the fence line. */
import * as THREE from 'three'
import type { Vec2 } from '@/core/model/types'
import { distance, lerp, normalize, perpendicular, sub } from '@/core/geometry/vec2'
import { MeshBuilder, world } from './meshBuilder'

const POST_SPACING = 200
const POST = 9
const PICKET_WIDTH = 8
const PICKET_GAP = 5

/** Geometry of a fence from `start` to `end` (plan cm), `height` cm tall. */
export function buildFenceGeometry(start: Vec2, end: Vec2, height: number): THREE.BufferGeometry {
  const mb = new MeshBuilder(1)
  const length = distance(start, end)
  const d = normalize(sub(end, start))
  const along = new THREE.Vector3(d.x, 0, d.y)
  const n = perpendicular(d)
  const across = new THREE.Vector3(n.x, 0, n.y)

  const posts = Math.max(1, Math.ceil(length / POST_SPACING))
  for (let i = 0; i <= posts; i++) {
    const p = lerp(start, end, i / posts)
    mb.beam(world(p.x, p.y, 0), world(p.x, p.y, height + 4), POST, POST, 0, along)
  }
  // Rails sit behind the pickets (toward the right side).
  const back = (p: Vec2, off: number): Vec2 => ({ x: p.x - n.x * off, y: p.y - n.y * off })
  for (const h of [height * 0.22, height * 0.78]) {
    mb.beam(
      world(back(start, 3).x, back(start, 3).y, h),
      world(back(end, 3).x, back(end, 3).y, h),
      3,
      8,
      0,
      across,
    )
  }
  const pitch = PICKET_WIDTH + PICKET_GAP
  const pickets = Math.floor((length - POST) / pitch)
  const first = (length - (pickets - 1) * pitch) / 2
  for (let i = 0; i < pickets; i++) {
    const p = lerp(start, end, (first + i * pitch) / length)
    mb.beam(world(p.x, p.y, 4), world(p.x, p.y, height - 6), PICKET_WIDTH, 2, 0, along)
  }
  return mb.build()
}
