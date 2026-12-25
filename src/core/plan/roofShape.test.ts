import { describe, expect, it } from 'vitest'
import { containsPoint } from '../geometry/polygon'
import type { Vec2 } from '../model/types'
import { buildRoofShape, roofParts, type Point3, type RoofShape } from './roofShape'

const v = (x: number, y: number): Vec2 => ({ x, y })

/** Clockwise on screen, like building outlines. */
const L = [v(0, 0), v(1000, 0), v(1000, 500), v(500, 500), v(500, 1000), v(0, 1000)]
const T = [
  v(0, 0),
  v(1200, 0),
  v(1200, 500),
  v(800, 500),
  v(800, 1100),
  v(400, 1100),
  v(400, 500),
  v(0, 500),
]
const U = [
  v(0, 0),
  v(1200, 0),
  v(1200, 900),
  v(800, 900),
  v(800, 400),
  v(400, 400),
  v(400, 900),
  v(0, 900),
]

/** Height of a planar polygon above (x, y), or null when (x, y) is outside it. */
function planeHeight(poly: Point3[], x: number, y: number): number | null {
  if (!containsPoint(poly, { x, y })) return null
  const [a, b, c] = poly.slice(0, 3) as [Point3, Point3, Point3]
  // Pick three points that are not in a line.
  const third =
    poly.find((p) => {
      const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
      return Math.abs(cross) > 1e-6
    }) ?? c
  const ux = b.x - a.x,
    uy = b.y - a.y,
    uz = b.z - a.z
  const wx = third.x - a.x,
    wy = third.y - a.y,
    wz = third.z - a.z
  const nx = uy * wz - uz * wy
  const ny = uz * wx - ux * wz
  const nz = ux * wy - uy * wx
  if (Math.abs(nz) < 1e-9) return null
  return a.z - (nx * (x - a.x) + ny * (y - a.y)) / nz
}

const roofAt = (shape: RoofShape, x: number, y: number) => {
  const hs = shape.surfaces.map((s) => planeHeight(s, x, y)).filter((h): h is number => h !== null)
  return hs.length ? Math.max(...hs) : null
}

function samples(outline: Vec2[], step = 50) {
  const xs = outline.map((p) => p.x)
  const ys = outline.map((p) => p.y)
  const inside: Vec2[] = []
  const outside: Vec2[] = []
  for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) {
    for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) {
      ;(containsPoint(outline, v(x, y)) ? inside : outside).push(v(x, y))
    }
  }
  return { inside, outside }
}

describe('roof parts', () => {
  it('splits L, T and U outlines into their wings', () => {
    expect(roofParts(L).rects).toHaveLength(2)
    expect(roofParts(T).rects).toHaveLength(2)
    expect(roofParts(U).rects).toHaveLength(3)
    expect(roofParts(L).exact).toBe(true)
  })

  it('keeps a rectangle whole and falls back to a box for slanted walls', () => {
    expect(roofParts([v(0, 0), v(800, 0), v(800, 600), v(0, 600)]).rects).toHaveLength(1)
    const slanted = roofParts([v(0, 0), v(800, 0), v(600, 600), v(0, 600)])
    expect(slanted.exact).toBe(false)
    expect(slanted.rects).toHaveLength(1)
  })

  it('finds the axes of a turned building', () => {
    const turn = (p: Vec2) =>
      v(p.x * Math.cos(0.3) - p.y * Math.sin(0.3), p.x * Math.sin(0.3) + p.y * Math.cos(0.3))
    const parts = roofParts(L.map(turn))
    expect(parts.exact).toBe(true)
    expect(parts.rects).toHaveLength(2)
  })
})

describe.each([
  ['L', L],
  ['T', T],
  ['U', U],
])('%s-shaped roofs', (_name, outline) => {
  const base = 270
  for (const kind of ['gable', 'hip', 'shed'] as const) {
    it(`${kind}: covers the house and nothing past the overhang`, () => {
      const roof = { kind, pitch: 35, overhang: 0, thickness: 20, direction: 0 }
      const shape = buildRoofShape({ outline, baseHeight: base, roof })
      const { inside, outside } = samples(outline)
      for (const p of inside)
        expect(roofAt(shape, p.x, p.y), `${p.x},${p.y}`).toBeGreaterThan(base - 1e-6)
      // The empty corner of an L (and the inside of a U) gets no roof.
      for (const p of outside) expect(roofAt(shape, p.x, p.y), `${p.x},${p.y}`).toBeNull()
    })
  }

  for (const kind of ['gable', 'hip'] as const) {
    it(`${kind}: no roof surface hides under another one`, () => {
      // With an overhang too: the narrower wing must not run on under the wider roof.
      const roof = { kind, pitch: 30, overhang: 40, thickness: 20, direction: 0 }
      const shape = buildRoofShape({ outline, baseHeight: base, roof })
      for (let x = -37; x < 1300; x += 23) {
        for (let y = -37; y < 1200; y += 23) {
          const hs = shape.surfaces.map((s) => planeHeight(s, x, y)).filter((h) => h !== null)
          if (hs.length > 1) expect(Math.max(...hs) - Math.min(...hs), `${x},${y}`).toBeLessThan(1)
        }
      }
    })
  }

  it('gable: no gable end stands inside the house', () => {
    const roof = { kind: 'gable' as const, pitch: 35, overhang: 30, thickness: 20, direction: 0 }
    const shape = buildRoofShape({ outline, baseHeight: base, roof })
    expect(shape.gableFacing).toHaveLength(shape.gables.length)
    for (const [i, g] of shape.gables.entries()) {
      // A point just outside the gable, in the direction it faces, is outside the house.
      const f = shape.gableFacing[i]!
      const cx = (g[0]!.x + g[1]!.x) / 2 + f.x * 5
      const cy = (g[0]!.y + g[1]!.y) / 2 + f.y * 5
      expect(containsPoint(outline, v(cx, cy))).toBe(false)
    }
  })
})

describe('rectangular roofs', () => {
  it('turns the ridge with the direction', () => {
    const outline = [v(0, 0), v(800, 0), v(800, 600), v(0, 600)]
    const roof = { kind: 'gable' as const, pitch: 45, overhang: 0, thickness: 20, direction: 90 }
    const shape = buildRoofShape({ outline, baseHeight: 270, roof })
    const top = Math.max(...shape.surfaces.flat().map((p) => p.z))
    // Ridge along y: half of 800 across.
    expect(top).toBeCloseTo(270 + 400)
  })

  it('gives a shed roof walls on its high sides only', () => {
    const outline = [v(0, 0), v(800, 0), v(800, 600), v(0, 600)]
    const roof = { kind: 'shed' as const, pitch: 20, overhang: 40, thickness: 20, direction: 0 }
    const shape = buildRoofShape({ outline, baseHeight: 270, roof })
    expect(shape.surfaces).toHaveLength(1)
    expect(shape.gables).toHaveLength(3)
    // Facing out: the high side faces +y.
    expect(shape.gableFacing.some((f) => f.y > 0.99)).toBe(true)
  })
})
