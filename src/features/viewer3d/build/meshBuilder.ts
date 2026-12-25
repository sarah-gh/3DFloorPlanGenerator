/**
 * Collects quads and polygons into one BufferGeometry with one material group per slot.
 * Everything is in world coordinates: x and z are plan x and y, y is height (all in cm).
 */
import * as THREE from 'three'
import type { Vec2 } from '@/core/model/types'
import { signedArea } from '@/core/geometry/polygon'

export type V3 = THREE.Vector3

export class MeshBuilder {
  private readonly slots: { positions: number[]; normals: number[]; uvs: number[] }[]

  constructor(slotCount: number) {
    this.slots = Array.from({ length: slotCount }, () => ({ positions: [], normals: [], uvs: [] }))
  }

  /**
   * Adds a planar convex or concave polygon facing `normal`. Points may be given in either
   * winding; they are reordered so the front face points along `normal`. `holes` are cut out
   * of it and must lie inside it.
   */
  polygon(contour: V3[], normal: V3, slot: number, holes: V3[][] = []): void {
    if (contour.length < 3) return
    const points = [...contour, ...holes.flat()]
    // Project onto the polygon's plane to triangulate in 2D.
    const n = normal.clone().normalize()
    // Sloped and vertical faces keep "up" as the texture's v axis, so roof tiles and bricks run
    // level. Only (nearly) horizontal faces use x.
    const helper = Math.abs(n.y) < 0.999 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
    const ax = new THREE.Vector3().crossVectors(helper, n).normalize()
    const ay = new THREE.Vector3().crossVectors(n, ax)
    const flat = (list: V3[]) => list.map((p) => new THREE.Vector2(p.dot(ax), p.dot(ay)))
    const tris = THREE.ShapeUtils.triangulateShape(flat(contour), holes.map(flat))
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

  /**
   * Adds a solid made by raising a plan polygon (cm) from height z0 to z1: its top, its sides,
   * and its bottom unless `bottom` is false. `holes` go right through it (a stairwell).
   */
  prism(
    base: readonly Vec2[],
    z0: number,
    z1: number,
    slot: number,
    bottom = true,
    holes: readonly (readonly Vec2[])[] = [],
  ): void {
    if (base.length < 3 || z1 <= z0) return
    const up = new THREE.Vector3(0, 1, 0)
    const at = (list: readonly Vec2[], h: number) => list.map((p) => world(p.x, p.y, h))
    this.polygon(
      at(base, z1),
      up,
      slot,
      holes.map((h) => at(h, z1)),
    )
    if (bottom) {
      this.polygon(
        base.map((p) => world(p.x, p.y, z0)),
        up.clone().negate(),
        slot,
      )
    }
    this.sides(base, z0, z1, slot, 1)
    for (const hole of holes) this.sides(hole, z0, z1, slot, -1)
  }

  /** Vertical faces around a plan polygon, facing out (`facing` 1) or in (-1). */
  private sides(points: readonly Vec2[], z0: number, z1: number, slot: number, facing: 1 | -1) {
    const sign = (signedArea(points) >= 0 ? 1 : -1) * facing
    for (let i = 0; i < points.length; i++) {
      const a = points[i]!
      const b = points[(i + 1) % points.length]!
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      if (len < 1e-6) continue
      // Outward is the left of each edge for clockwise-on-screen polygons.
      const n = new THREE.Vector3(((b.y - a.y) / len) * sign, 0, (-(b.x - a.x) / len) * sign)
      this.quad(
        world(a.x, a.y, z0),
        world(b.x, b.y, z0),
        world(b.x, b.y, z1),
        world(a.x, a.y, z1),
        n,
        slot,
      )
    }
  }

  /**
   * Adds a straight bar from `from` to `to` (world cm) with a `width` x `depth` cross-section:
   * posts, rails, pickets, handrails. `width` runs along `side` (or across the bar, level).
   */
  beam(from: V3, to: V3, width: number, depth: number, slot: number, side?: V3): void {
    const dir = new THREE.Vector3().subVectors(to, from)
    if (dir.lengthSq() < 1e-9) return
    dir.normalize()
    let across = side?.clone() ?? new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0))
    if (across.lengthSq() < 1e-9) across = new THREE.Vector3(1, 0, 0)
    across.normalize()
    const up = new THREE.Vector3().crossVectors(across, dir).normalize()
    const a = across.clone().multiplyScalar(width / 2)
    const u = up.clone().multiplyScalar(depth / 2)
    const corner = (p: V3, sa: number, su: number) =>
      p.clone().addScaledVector(a, sa).addScaledVector(u, su)
    const faces: [number, number, V3][] = [
      [1, 0, across],
      [-1, 0, across.clone().negate()],
      [0, 1, up],
      [0, -1, up.clone().negate()],
    ]
    for (const [sa, su, n] of faces) {
      // The two corners of this side of the cross-section.
      const c1: [number, number] = sa !== 0 ? [sa, -1] : [-1, su]
      const c2: [number, number] = sa !== 0 ? [sa, 1] : [1, su]
      this.quad(
        corner(from, ...c1),
        corner(to, ...c1),
        corner(to, ...c2),
        corner(from, ...c2),
        n,
        slot,
      )
    }
    for (const [p, n] of [
      [from, dir.clone().negate()],
      [to, dir],
    ] as const) {
      this.quad(corner(p, -1, -1), corner(p, 1, -1), corner(p, 1, 1), corner(p, -1, 1), n, slot)
    }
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
