/**
 * Simple procedural door and window models, built in the opening's local frame:
 * x along the wall, y up, z across the wall (+z toward the wall's right face).
 * The catalog (phase 4) adds real models; these stay as the fallback.
 */
import * as THREE from 'three'
import type { Opening } from '@/core/model/types'
import type { MaterialLibrary } from './materials'

const FRAME = 6
const BOX = new THREE.BoxGeometry(1, 1, 1)

function box(
  material: THREE.Material,
  size: [number, number, number],
  position: [number, number, number],
): THREE.Mesh {
  const mesh = new THREE.Mesh(BOX, material)
  mesh.scale.set(...size)
  mesh.position.set(...position)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function door(o: Opening, depth: number, m: MaterialLibrary): THREE.Group {
  const g = new THREE.Group()
  const w = o.width
  const h = o.height
  const frameDepth = depth + 2
  g.add(box(m.frame, [FRAME, h, frameDepth], [-w / 2 + FRAME / 2, h / 2, 0]))
  g.add(box(m.frame, [FRAME, h, frameDepth], [w / 2 - FRAME / 2, h / 2, 0]))
  g.add(box(m.frame, [w, FRAME, frameDepth], [0, h - FRAME / 2, 0]))
  // The leaf sits flush with the face it opens toward.
  const leafZ = (o.flipped ? 1 : -1) * (depth / 2 - 3)
  g.add(box(m.doorLeaf, [w - FRAME * 2, h - FRAME, 4], [0, (h - FRAME) / 2, leafZ]))
  const handleX = (o.hingeSide === 'start' ? 1 : -1) * (w / 2 - FRAME - 8)
  for (const side of [-1, 1]) {
    g.add(box(m.metal, [12, 2.5, 2.5], [handleX, 100, leafZ + side * 3.5]))
  }
  return g
}

function windowModel(o: Opening, depth: number, m: MaterialLibrary): THREE.Group {
  const g = new THREE.Group()
  const w = o.width
  const h = o.height
  const y0 = o.sillHeight
  const frameDepth = Math.min(depth, 10)
  g.add(box(m.frame, [FRAME, h, frameDepth], [-w / 2 + FRAME / 2, y0 + h / 2, 0]))
  g.add(box(m.frame, [FRAME, h, frameDepth], [w / 2 - FRAME / 2, y0 + h / 2, 0]))
  g.add(box(m.frame, [w, FRAME, frameDepth], [0, y0 + FRAME / 2, 0]))
  g.add(box(m.frame, [w, FRAME, frameDepth], [0, y0 + h - FRAME / 2, 0]))
  if (w >= 120)
    g.add(box(m.frame, [FRAME * 0.8, h - FRAME * 2, frameDepth * 0.8], [0, y0 + h / 2, 0]))
  const glass = box(m.glass, [w - FRAME * 2, h - FRAME * 2, 1], [0, y0 + h / 2, 0])
  glass.castShadow = false
  g.add(glass)
  // An outside sill board.
  g.add(box(m.frame, [w + 8, 3, depth / 2 + 4], [0, y0 - 1.5, depth / 4 + 2]))
  return g
}

/**
 * The model for an opening, or null for arches (an empty opening).
 * `outsideSign` is +1 when the outside is the wall's right face, -1 for the left face.
 */
export function createOpeningModel(
  o: Opening,
  wallThickness: number,
  materials: MaterialLibrary,
  outsideSign: number,
): THREE.Group | null {
  if (o.kind === 'door') return door(o, wallThickness, materials)
  if (o.kind === 'window') {
    const g = windowModel(o, wallThickness, materials)
    if (outsideSign < 0) g.scale.z = -1
    return g
  }
  return null
}
