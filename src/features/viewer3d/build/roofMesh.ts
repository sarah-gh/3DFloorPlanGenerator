import * as THREE from 'three'
import type { Point3, RoofShape } from '@/core/plan/roofShape'
import { MeshBuilder } from './meshBuilder'

const toWorld = (p: Point3) => new THREE.Vector3(p.x, p.z, p.y)

/** Newell's method: a robust normal for a planar polygon. */
function polygonNormal(points: THREE.Vector3[]): THREE.Vector3 {
  const n = new THREE.Vector3()
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]!
    n.x += (a.y - b.y) * (a.z + b.z)
    n.y += (a.z - b.z) * (a.x + b.x)
    n.z += (a.x - b.x) * (a.y + b.y)
  })
  return n.normalize()
}

export const ROOF_SLOTS = { surface: 0, gable: 1 } as const

/**
 * Turns a roof shape into geometry. Surfaces face up and gables face the way `gableFacing`
 * says (or away from `center`, a point inside the building, in world coordinates).
 */
export function buildRoofGeometry(shape: RoofShape, center: THREE.Vector3): THREE.BufferGeometry {
  const mb = new MeshBuilder(2)
  /** Orients a face so it points away from the building horizontally. */
  const outward = (pts: THREE.Vector3[], n: THREE.Vector3) => {
    const c = pts.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(pts.length)
    return n.dot(new THREE.Vector3(c.x - center.x, 0, c.z - center.z)) < 0 ? n.negate() : n
  }
  for (const poly of shape.surfaces) {
    const pts = poly.map(toWorld)
    const n = polygonNormal(pts)
    mb.polygon(pts, n.y < 0 ? n.negate() : n, ROOF_SLOTS.surface)
  }
  for (const poly of shape.edges) {
    const pts = poly.map(toWorld)
    const n = polygonNormal(pts)
    // The underside of a flat roof faces down; its edges face out.
    const oriented = Math.abs(n.y) > 0.5 ? (n.y > 0 ? n.negate() : n) : outward(pts, n)
    mb.polygon(pts, oriented, ROOF_SLOTS.surface)
  }
  shape.gables.forEach((poly, i) => {
    const pts = poly.map(toWorld)
    const n = polygonNormal(pts)
    const facing = shape.gableFacing[i]
    // Face the way the shape says; fall back to facing away from the building's middle.
    const oriented = facing
      ? n.dot(new THREE.Vector3(facing.x, 0, facing.y)) < 0
        ? n.negate()
        : n
      : outward(pts, n)
    mb.polygon(pts, oriented, ROOF_SLOTS.gable)
  })
  return mb.build()
}
