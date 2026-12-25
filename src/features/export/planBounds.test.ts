import { describe, expect, it } from 'vitest'
import { createLevel } from '@/core/model/factory'
import { addWall } from '@/core/operations/walls'
import { vec } from '@/core/geometry/vec2'
import { levelBounds, scaleBarLength } from './planBounds'

describe('plan export bounds', () => {
  it('frames the walls with a margin', () => {
    const level = createLevel('L')
    expect(levelBounds(level)).toBeNull()
    addWall(level, vec(0, 0), vec(500, 0), { thickness: 20, height: 270 })
    addWall(level, vec(500, 0), vec(500, 300), { thickness: 20, height: 270 })
    expect(levelBounds(level, 50)).toEqual({ x: -50, y: -50, width: 600, height: 400 })
  })

  it('picks a round scale bar', () => {
    expect(scaleBarLength(1200)).toBe(500)
    expect(scaleBarLength(400)).toBe(100)
    expect(scaleBarLength(4000)).toBe(1000)
  })
})
