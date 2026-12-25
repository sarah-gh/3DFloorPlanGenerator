/**
 * Roof shapes as 3D polygons in plan space: x and y as in the plan, z is height (cm).
 *
 * A flat roof follows the building outline exactly. Pitched roofs (gable, hip, shed) are
 * built over the outline's bounding rectangle along the roof direction, so they fit
 * rectangular buildings exactly and cover the bounding box of other shapes.
 */
import type { Roof, Vec2 } from '../model/types'
import { offsetPolygon, signedArea } from '../geometry/polygon'

export interface Point3 {
  x: number
  y: number
  z: number
}

export interface RoofShape {
  /** Roof surfaces (top side), each a planar polygon. */
  surfaces: Point3[][]
  /** Wall infill between the wall tops and the roof (gable ends, shed sides). */
  gables: Point3[][]
  /** Underside and edges, for flat roofs with thickness. */
  edges: Point3[][]
}

export interface RoofInput {
  /** Outline along the walls' outer faces, clockwise on screen. */
  outline: Vec2[]
  /** Height of the wall tops. */
  baseHeight: number
  roof: Pick<Roof, 'kind' | 'pitch' | 'overhang' | 'thickness' | 'direction'>
}

const p3 = (x: number, y: number, z: number): Point3 => ({ x, y, z })

export function buildRoofShape({ outline, baseHeight, roof }: RoofInput): RoofShape {
  if (outline.length < 3) return { surfaces: [], gables: [], edges: [] }
  if (roof.kind === 'flat') return flatRoof(outline, baseHeight, roof)
  return pitchedRoof(outline, baseHeight, roof)
}

function flatRoof(outline: Vec2[], base: number, roof: RoofInput['roof']): RoofShape {
  const ring = signedArea(outline) > 0 ? outline : [...outline].reverse()
  const grown = offsetPolygon(ring, roof.overhang)
  const top = base + roof.thickness
  const surfaces = [grown.map((p) => p3(p.x, p.y, top))]
  const edges: Point3[][] = [[...grown].reverse().map((p) => p3(p.x, p.y, base))]
  grown.forEach((a, i) => {
    const b = grown[(i + 1) % grown.length]!
    edges.push([p3(a.x, a.y, base), p3(b.x, b.y, base), p3(b.x, b.y, top), p3(a.x, a.y, top)])
  })
  return { surfaces, gables: [], edges }
}

function pitchedRoof(outline: Vec2[], base: number, roof: RoofInput['roof']): RoofShape {
  const rad = (roof.direction * Math.PI) / 180
  // u runs along the ridge, v across it.
  const u = { x: Math.cos(rad), y: Math.sin(rad) }
  const v = { x: -u.y, y: u.x }
  const us = outline.map((p) => p.x * u.x + p.y * u.y)
  const vs = outline.map((p) => p.x * v.x + p.y * v.y)
  const wall = {
    u0: Math.min(...us),
    u1: Math.max(...us),
    v0: Math.min(...vs),
    v1: Math.max(...vs),
  }
  const ov = roof.overhang
  const eave = { u0: wall.u0 - ov, u1: wall.u1 + ov, v0: wall.v0 - ov, v1: wall.v1 + ov }
  const slope = Math.tan((roof.pitch * Math.PI) / 180)
  const at = (uu: number, vv: number, z: number) => p3(u.x * uu + v.x * vv, u.y * uu + v.y * vv, z)

  // Height of a roof plane that rises from the wall line at `from` (height `base`).
  const rise = (distanceFromWallLine: number) => base + distanceFromWallLine * slope
  const eaveZ = rise(-ov)

  if (roof.kind === 'shed') {
    const highZ = rise(wall.v1 - wall.v0 + ov)
    const topAtWall = rise(wall.v1 - wall.v0)
    return {
      surfaces: [
        [
          at(eave.u0, eave.v0, eaveZ),
          at(eave.u1, eave.v0, eaveZ),
          at(eave.u1, eave.v1, highZ),
          at(eave.u0, eave.v1, highZ),
        ],
      ],
      gables: [
        [at(wall.u0, wall.v0, base), at(wall.u0, wall.v1, base), at(wall.u0, wall.v1, topAtWall)],
        [at(wall.u1, wall.v1, base), at(wall.u1, wall.v0, base), at(wall.u1, wall.v1, topAtWall)],
        [
          at(wall.u0, wall.v1, base),
          at(wall.u1, wall.v1, base),
          at(wall.u1, wall.v1, topAtWall),
          at(wall.u0, wall.v1, topAtWall),
        ],
      ],
      edges: [],
    }
  }

  const mid = (eave.v0 + eave.v1) / 2
  const ridgeZ = rise(mid - wall.v0)

  if (roof.kind === 'gable') {
    return {
      surfaces: [
        [
          at(eave.u0, eave.v0, eaveZ),
          at(eave.u1, eave.v0, eaveZ),
          at(eave.u1, mid, ridgeZ),
          at(eave.u0, mid, ridgeZ),
        ],
        [
          at(eave.u1, eave.v1, eaveZ),
          at(eave.u0, eave.v1, eaveZ),
          at(eave.u0, mid, ridgeZ),
          at(eave.u1, mid, ridgeZ),
        ],
      ],
      gables: [
        [at(wall.u0, wall.v1, base), at(wall.u0, wall.v0, base), at(wall.u0, mid, ridgeZ)],
        [at(wall.u1, wall.v0, base), at(wall.u1, wall.v1, base), at(wall.u1, mid, ridgeZ)],
      ],
      edges: [],
    }
  }

  // Hip: every side slopes. The ridge is shortened by half the depth at each end; when the
  // roof is not longer than it is deep, the ridge becomes a single peak.
  const halfDepth = (eave.v1 - eave.v0) / 2
  const r0 = Math.min(eave.u0 + halfDepth, (eave.u0 + eave.u1) / 2)
  const r1 = Math.max(eave.u1 - halfDepth, (eave.u0 + eave.u1) / 2)
  const hipZ = eaveZ + Math.min(halfDepth, (eave.u1 - eave.u0) / 2) * slope
  const ridgeA = at(r0, mid, hipZ)
  const ridgeB = at(r1, mid, hipZ)
  const c00 = at(eave.u0, eave.v0, eaveZ)
  const c10 = at(eave.u1, eave.v0, eaveZ)
  const c11 = at(eave.u1, eave.v1, eaveZ)
  const c01 = at(eave.u0, eave.v1, eaveZ)
  return {
    surfaces: [
      [c00, c10, ridgeB, ridgeA],
      [c11, c01, ridgeA, ridgeB],
      [c01, c00, ridgeA],
      [c10, c11, ridgeB],
    ],
    gables: [],
    edges: [],
  }
}
