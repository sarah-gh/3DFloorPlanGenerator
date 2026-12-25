/**
 * Collects quads and polygons into one BufferGeometry with one material group per slot.
 * Everything is in world coordinates: x and z are plan x and y, y is height (all in cm).
 */
import * as THREE from 'three'

export type V3 = THREE.Vector3

export class MeshBuilder {
  private readonly slots: { positions: number[]; normals: number[]; uvs: number[] }[]

  constructor(slotCount: number) {
    this.slots = Array.from({ length: slotCount }, () => ({ positions: [], normals: [], uvs: [] }))
  }

  /**
   * Adds a planar convex or concave polygon facing `normal`. Points may be given in either
   * winding; they are reordered so the front face points along `normal`.
   */
  polygon(points: V3[], normal: V3, slot: number): void {
    if (points.length < 3) return
    // Project onto the polygon's plane to triangulate in 2D.
    const n = normal.clone().normalize()
    // Sloped and vertical faces keep "up" as the texture's v axis, so roof tiles and bricks run
    // level. Only (nearly) horizontal faces use x.
    const helper = Math.abs(n.y) < 0.999 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
    const ax = new THREE.Vector3().crossVectors(helper, n).normalize()
    const ay = new THREE.Vector3().crossVectors(n, ax)
    const flat = points.map((p) => new THREE.Vector2(p.dot(ax), p.dot(ay)))
    const tris = THREE.ShapeUtils.triangulateShape(flat, [])
    const out = this.slots[slot]!
    for (const [i, j, k] of tris) {
      let a = points[i!]!
      let b = points[j!]!
      const c = points[k!]!
      const face = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a))
      if (face.dot(n) < 0) [a, b] = [b, a]
      for (const p of [a, b, c]) {
        out.positions.push(p.x, p.y, p.z)
        out.normals.push(n.x, n.y, n.z)
        // World-space UVs in meters, so textures keep their real size on every surface.
        out.uvs.push(p.dot(ax) / 100, p.dot(ay) / 100)
      }
    }
  }

  /** Adds a quad a-b-c-d (in order around it) facing `normal`. */
  quad(a: V3, b: V3, c: V3, d: V3, normal: V3, slot: number): void {
    this.polygon([a, b, c, d], normal, slot)
  }

  get isEmpty(): boolean {
    return this.slots.every((s) => s.positions.length === 0)
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry()
    const positions: number[] = []
    const normals: number[] = []
    const uvs: number[] = []
    this.slots.forEach((s, slot) => {
      const start = positions.length / 3
      positions.push(...s.positions)
      normals.push(...s.normals)
      uvs.push(...s.uvs)
      const count = s.positions.length / 3
      if (count > 0) geometry.addGroup(start, count, slot)
    })
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    return geometry
  }
}

/** Plan point (x, y) at height h, in world coordinates. */
export const world = (x: number, y: number, h: number) => new THREE.Vector3(x, h, y)
