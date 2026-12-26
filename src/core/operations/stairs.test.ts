import { describe, expect, it } from 'vitest'
import { containsPoint, signedArea } from '../geometry/polygon'
import type { Stair } from '../model/types'
import { comfortableLengths, stairLayout, stairSteps, treadDepth } from './stairs'

const finish = { materialId: 'wood-planks', color: '#ffffff' }
const lStair = (turn: 'left' | 'right', rotation = 0): Stair => ({
  id: 's',
  position: { x: 0, y: 0 },
  rotation,
  width: 100,
  length: 280,
  shape: 'l',
  turn,
  length2: 180,
  railing: true,
  finish,
})
const area = (q: { x: number; y: number }[]) => Math.abs(signedArea(q))
const centerOf = (q: { x: number; y: number }[]) => ({
  x: q.reduce((s, p) => s + p.x, 0) / q.length,
  y: q.reduce((s, p) => s + p.y, 0) / q.length,
})

describe('L-shaped stairs', () => {
  it('climbs to the floor above with one landing', () => {
    const layout = stairLayout(lStair('right'), 270)
    const { count, riser } = stairSteps(270)
    expect(layout.treads).toHaveLength(count)
    expect(layout.treads.filter((t) => t.landing)).toHaveLength(1)
    expect(layout.treads.at(-1)!.height).toBeCloseTo(270)
    // Every step is one riser higher than the one before.
    layout.treads.forEach((t, i) => expect(t.height).toBeCloseTo((i + 1) * riser))
  })

  it('fills its L outline with steps and nothing else', () => {
    for (const turn of ['left', 'right'] as const) {
      const layout = stairLayout(lStair(turn, 30), 270)
      const steps = layout.treads.reduce((s, t) => s + area(t.quad), 0)
      // First run 280 × 100, plus the second run 180 × 100.
      expect(area(layout.footprint)).toBeCloseTo(280 * 100 + 180 * 100, 3)
      expect(steps).toBeCloseTo(area(layout.footprint), 3)
      for (const t of layout.treads) {
        expect(containsPoint(layout.footprint, centerOf(t.quad))).toBe(true)
      }
      // Clockwise on screen, like every other outline.
      expect(signedArea(layout.footprint)).toBeGreaterThan(0)
    }
  })

  it('turns right or left at the landing', () => {
    // Climbing toward -y (up the screen), a right turn heads to +x.
    const right = stairLayout(lStair('right'), 270).path
    const left = stairLayout(lStair('left'), 270).path
    expect(right.at(-1)!.x).toBeGreaterThan(right[1]!.x)
    expect(left.at(-1)!.x).toBeLessThan(left[1]!.x)
    expect(right[1]!.y).toBeLessThan(right[0]!.y)
  })

  it('has rails on both sides that only climb', () => {
    const layout = stairLayout(lStair('right'), 270)
    expect(layout.rails).toHaveLength(2)
    for (const rail of layout.rails) {
      for (let i = 1; i < rail.length; i++) {
        expect(rail[i]!.height).toBeGreaterThanOrEqual(rail[i - 1]!.height)
      }
    }
  })

  it('suggests lengths that give comfortable steps', () => {
    const s = { ...lStair('right'), ...comfortableLengths(lStair('right'), 270) }
    expect(treadDepth(s, 270)).toBeGreaterThanOrEqual(24)
    expect(treadDepth(lStair('right'), 270)).toBeGreaterThanOrEqual(24)
  })

  it('keeps straight stairs as they were', () => {
    const straight: Stair = { ...lStair('right'), shape: undefined, length: 320 }
    const layout = stairLayout(straight, 270)
    expect(layout.footprint).toEqual([
      { x: -50, y: -160 },
      { x: 50, y: -160 },
      { x: 50, y: 160 },
      { x: -50, y: 160 },
    ])
    expect(layout.treads).toHaveLength(15)
    expect(treadDepth(straight, 270)).toBeCloseTo(320 / 15)
  })
})
