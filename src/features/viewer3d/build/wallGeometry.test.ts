import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createLevel } from '@/core/model/factory'
import { addWall } from '@/core/operations/walls'
import { addOpening } from '@/core/operations/openings'
import { computeWallOutlines } from '@/core/plan/wallOutline'
import { vec } from '@/core/geometry/vec2'
import { signedArea } from '@/core/geometry/polygon'
import { openingOutline } from '@/core/openings/shape'
import { buildWallGeometry, WALL_SLOTS } from './wallGeometry'

/** Total triangle area of one material slot, and the average normal of that slot. */
function slotStats(g: THREE.BufferGeometry, slot: number) {
  const pos = g.getAttribute('position')
  const nor = g.getAttribute('normal')
  let area = 0
  const normal = new THREE.Vector3()
  for (const group of g.groups.filter((gr) => gr.materialIndex === slot)) {
    for (let i = group.start; i < group.start + group.count; i += 3) {
      const a = new THREE.Vector3().fromBufferAttribute(pos, i)
      const b = new THREE.Vector3().fromBufferAttribute(pos, i + 1)
      const c = new THREE.Vector3().fromBufferAttribute(pos, i + 2)
      const cr = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a))
      area += cr.length() / 2
      // Winding must agree with the stored normal.
      expect(cr.dot(new THREE.Vector3().fromBufferAttribute(nor, i))).toBeGreaterThan(0)
      normal.add(new THREE.Vector3().fromBufferAttribute(nor, i))
    }
  }
  return { area, normal: normal.normalize() }
}

function setup(withWindow: boolean, catalogId = 'w') {
  const level = createLevel('L')
  const [wallId] = addWall(level, vec(0, 0), vec(400, 0), { thickness: 20, height: 270 })
  if (withWindow) {
    addOpening(level, {
      wallId: wallId!,
      kind: 'window',
      catalogId,
      offset: 200,
      width: 100,
      height: 120,
      sillHeight: 90,
    })
  }
  const wall = level.walls[wallId!]!
  return {
    wall,
    outline: computeWallOutlines(level).get(wallId!)!,
    openings: Object.values(level.openings),
  }
}

describe('wall geometry', () => {
  it('builds both faces of a plain wall', () => {
    const { wall, outline, openings } = setup(false)
    const g = buildWallGeometry({
      wall,
      outline,
      openings,
      height: 270,
      freeStart: true,
      freeEnd: true,
    })
    const left = slotStats(g, WALL_SLOTS.left)
    expect(left.area).toBeCloseTo(400 * 270)
    // The wall runs along +x; its left face (screen up, -y in plan) faces world -z.
    expect(left.normal.z).toBeCloseTo(-1)
    expect(slotStats(g, WALL_SLOTS.right).normal.z).toBeCloseTo(1)
    // Top (400 × 20) plus two end caps (20 × 270).
    expect(slotStats(g, WALL_SLOTS.trim).area).toBeCloseTo(400 * 20 + 2 * 20 * 270)
  })

  it('cuts a hole for a window and adds its reveals', () => {
    const { wall, outline, openings } = setup(true)
    const g = buildWallGeometry({
      wall,
      outline,
      openings,
      height: 270,
      freeStart: false,
      freeEnd: false,
    })
    expect(slotStats(g, WALL_SLOTS.left).area).toBeCloseTo(400 * 270 - 100 * 120)
    expect(slotStats(g, WALL_SLOTS.right).area).toBeCloseTo(400 * 270 - 100 * 120)
    // Top + two jambs (20 × 120) + lintel and sill (100 × 20 each).
    expect(slotStats(g, WALL_SLOTS.trim).area).toBeCloseTo(400 * 20 + 2 * 20 * 120 + 2 * 100 * 20)
  })

  it('leaves out openings above a cut-down wall', () => {
    const { wall, outline, openings } = setup(true)
    const g = buildWallGeometry({
      wall,
      outline,
      openings,
      height: 40,
      freeStart: false,
      freeEnd: false,
    })
    expect(slotStats(g, WALL_SLOTS.left).area).toBeCloseTo(400 * 40)
  })

  it('cuts round and arched holes to their shape', () => {
    for (const [id, shape] of [
      ['window-round', 'round'],
      ['window-arched', 'arched'],
    ] as const) {
      const { wall, outline, openings } = setup(true, id)
      const g = buildWallGeometry({
        wall,
        outline,
        openings,
        height: 270,
        freeStart: false,
        freeEnd: false,
      })
      const hole = signedArea(openingOutline(shape, 100, 120))
      expect(slotStats(g, WALL_SLOTS.left).area).toBeCloseTo(400 * 270 - hole, 0)
      expect(slotStats(g, WALL_SLOTS.right).area).toBeCloseTo(400 * 270 - hole, 0)
    }
  })
})
