import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { Stair } from '@/core/model/types'
import { buildFenceGeometry } from './fenceMesh'
import { MeshBuilder, world } from './meshBuilder'
import { buildStairGeometry } from './stairMesh'

const stair: Stair = {
  id: 's',
  position: { x: 100, y: 200 },
  rotation: 0,
  width: 100,
  length: 300,
  railing: false,
  finish: { materialId: 'wood-planks', color: '#ffffff' },
}

/** Total area of the triangles of a geometry. */
function area(g: THREE.BufferGeometry): number {
  const p = g.getAttribute('position')
  let sum = 0
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1)
    c.fromBufferAttribute(p, i + 2)
    sum += new THREE.Triangle(a, b, c).getArea()
  }
  return sum
}

describe('stairs', () => {
  it('climb from the bottom end to the full rise at the top', () => {
    const g = buildStairGeometry(stair, 270)
    const box = g.boundingBox!
    expect(box.min.x).toBeCloseTo(50)
    expect(box.max.x).toBeCloseTo(150)
    expect(box.min.z).toBeCloseTo(50)
    expect(box.max.z).toBeCloseTo(350)
    expect(box.max.y).toBeCloseTo(270)
    // 15 steps of 18 cm: the step tops alone cover the footprint.
    expect(area(g)).toBeGreaterThan(100 * 300)
  })

  it('turn with their rotation', () => {
    const box = buildStairGeometry({ ...stair, rotation: 90 }, 270).boundingBox!
    expect(box.max.x - box.min.x).toBeCloseTo(300)
    expect(box.max.z - box.min.z).toBeCloseTo(100)
  })

  it('add a handrail above the steps', () => {
    const box = buildStairGeometry({ ...stair, railing: true }, 270).boundingBox!
    expect(box.max.y).toBeGreaterThan(270 + 80)
  })
})

describe('fences', () => {
  it('run the length of the fence at its height', () => {
    const box = buildFenceGeometry({ x: 0, y: 0 }, { x: 500, y: 0 }, 110).boundingBox!
    expect(box.max.x - box.min.x).toBeGreaterThanOrEqual(500)
    expect(box.max.y).toBeGreaterThanOrEqual(110)
    expect(box.max.z - box.min.z).toBeLessThan(20)
  })
})

describe('mesh builder', () => {
  it('cuts holes out of polygons', () => {
    const square = (s: number, o = 0) =>
      [
        [o, o],
        [o + s, o],
        [o + s, o + s],
        [o, o + s],
      ].map(([x, y]) => world(x!, y!, 0))
    const mb = new MeshBuilder(1)
    mb.polygon(square(100), new THREE.Vector3(0, 1, 0), 0, [square(20, 40)])
    expect(area(mb.build())).toBeCloseTo(100 * 100 - 20 * 20)
  })

  it('raises prisms with holes going through them', () => {
    const mb = new MeshBuilder(1)
    const base = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ]
    const hole = base.map((p) => ({ x: 40 + p.x / 5, y: 40 + p.y / 5 }))
    mb.prism(base, -10, 0, 0, false, [hole])
    // Top with the hole, outer sides, and the stairwell's sides.
    expect(area(mb.build())).toBeCloseTo(100 * 100 - 400 + 4 * 100 * 10 + 4 * 20 * 10)
  })
})
