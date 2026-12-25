import { describe, expect, it } from 'vitest'
import { createLevel } from '../model/factory'
import { vec } from '../geometry/vec2'
import { addWall } from '../operations/walls'
import { FURNITURE, footprintSize } from './catalog'
import { blockedByWall, footprint } from './placement'
import { RUG_PRESETS, rugKey, rugStyle } from './rugs'

describe('rugs', () => {
  it('are in the catalog, each in the Rugs category', () => {
    for (const r of RUG_PRESETS) {
      const def = FURNITURE.find((d) => d.id === r.id)
      expect(def).toMatchObject({ category: 'rugs', rug: true, placement: 'floor' })
    }
  })

  it('take the item’s own size, pattern and colors over the preset’s', () => {
    const item = { catalogId: 'rug-persian', pattern: 'checks' as const, accent: '#000000' }
    expect(rugStyle(item)).toMatchObject({ pattern: 'checks', accent: '#000000', color: '#8c2f2b' })
    expect(footprintSize('rug-persian', { width: 120, depth: 180 })).toMatchObject({
      width: 120,
      depth: 180,
    })
    expect(rugStyle({ catalogId: 'sofa-2' })).toBeNull()
  })

  it('change their key when anything about the picture changes', () => {
    const style = rugStyle({ catalogId: 'rug-kilim' })!
    const key = rugKey(style, 160, 230)
    expect(rugKey(style, 160, 231)).not.toBe(key)
    expect(rugKey({ ...style, round: true }, 160, 230)).not.toBe(key)
  })

  it('check walls with their own size', () => {
    const level = createLevel('L')
    addWall(level, vec(0, 0), vec(1000, 0), { thickness: 20 })
    const at = vec(500, 150)
    expect(blockedByWall(level, 'rug-plain', at, 0)).toBe(false)
    // Stretched to 300 cm deep, it reaches the wall at y = 10.
    expect(blockedByWall(level, 'rug-plain', at, 0, { width: 140, depth: 300 })).toBe(true)
    expect(footprint('rug-plain', at, 0, { width: 100, depth: 100 })[0]).toEqual(vec(450, 100))
  })
})
