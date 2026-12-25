import { describe, expect, it } from 'vitest'
import { signedArea as polygonArea } from '@/core/geometry/polygon'
import { archRise, openingOutline, openingProfile } from './shape'

/** Area under a profile: the opening's area as the wall sees it. */
const profileArea = (p: { x: number; bottom: number; top: number }[]) =>
  p.slice(1).reduce((s, b, i) => {
    const a = p[i]!
    return s + ((b.x - a.x) * (a.top - a.bottom + (b.top - b.bottom))) / 2
  }, 0)

describe('opening shapes', () => {
  it('gives every shape a counter-clockwise outline within its box', () => {
    for (const shape of ['rect', 'arched', 'round'] as const) {
      const pts = openingOutline(shape, 100, 160)
      expect(polygonArea(pts)).toBeGreaterThan(0)
      for (const p of pts) {
        expect(Math.abs(p.x)).toBeLessThanOrEqual(50 + 1e-9)
        expect(p.y).toBeGreaterThanOrEqual(-1e-9)
        expect(p.y).toBeLessThanOrEqual(160 + 1e-9)
      }
    }
  })

  it('caps an arch at half the width, or the whole height when short', () => {
    expect(archRise(100, 200)).toBe(50)
    expect(archRise(200, 60)).toBe(60)
  })

  it('has areas close to the true shapes', () => {
    expect(polygonArea(openingOutline('rect', 100, 160))).toBeCloseTo(16000)
    // A circle of radius 35, with 36 sides.
    expect(polygonArea(openingOutline('round', 70, 70)) / (Math.PI * 35 * 35)).toBeCloseTo(1, 1)
    // 110 cm of rectangle under a half circle of radius 50.
    const arched = 100 * 110 + (Math.PI * 50 * 50) / 2
    expect(polygonArea(openingOutline('arched', 100, 160)) / arched).toBeCloseTo(1, 1)
  })

  it('profiles match their outlines', () => {
    for (const shape of ['rect', 'arched', 'round'] as const) {
      const profile = openingProfile(shape, 90, 150)
      expect(profile[0]!.x).toBeCloseTo(-45)
      expect(profile.at(-1)!.x).toBeCloseTo(45)
      expect(profileArea(profile)).toBeCloseTo(polygonArea(openingOutline(shape, 90, 150)), 0)
    }
  })
})
