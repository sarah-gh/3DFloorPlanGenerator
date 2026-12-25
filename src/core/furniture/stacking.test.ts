import { describe, expect, it } from 'vitest'
import { createLevel } from '../model/factory'
import { vec } from '../geometry/vec2'
import { addFurniture, duplicateFurniture } from '../operations/furniture'
import { deleteItems } from '../operations/delete'
import { hitTest } from '../plan/hitTest'
import { getFurniture } from './catalog'
import { carryRiders, isOnTop, ridersOf, surfaceUnder } from './stacking'

const TABLE = 'table-wooden'
const VASE = 'vase-ceramic'
const top = () => getFurniture(TABLE)!.surface!.height

function scene() {
  const level = createLevel('L')
  const table = addFurniture(level, TABLE, vec(300, 300))
  const vase = addFurniture(level, VASE, vec(310, 300), 0, top())
  return { level, table, vase }
}

describe('furniture tops', () => {
  it('are measured for tables, and small things can go on them', () => {
    expect(top()).toBeGreaterThan(70)
    expect(top()).toBeLessThan(90)
    expect(getFurniture(VASE)!.stackable).toBe(true)
    expect(getFurniture('sofa-2')!.stackable).toBeFalsy()
  })

  it('cover the table, turned with it', () => {
    const { level, table } = scene()
    const item = level.furniture[table]!
    expect(isOnTop(item, vec(300, 300))).toBe(true)
    expect(isOnTop(item, vec(350, 300))).toBe(true)
    expect(isOnTop(item, vec(300, 350))).toBe(false)
    item.rotation = 90
    expect(isOnTop(item, vec(300, 350))).toBe(true)
  })

  it('give the height under a point, highest first', () => {
    const { level, table } = scene()
    expect(surfaceUnder(level, vec(300, 300))).toEqual({ itemId: table, height: top() })
    expect(surfaceUnder(level, vec(500, 500))).toBeNull()
    expect(surfaceUnder(level, vec(300, 300), new Set([table]))).toBeNull()
  })

  it('carry what stands on them', () => {
    const { level, table, vase } = scene()
    expect(ridersOf(level, table)).toEqual([vase])
    level.furniture[vase]!.elevation = 0
    expect(ridersOf(level, table)).toEqual([])
  })

  it('move and turn their riders with them', () => {
    const riders = new Map([['v', 't']])
    const riderStarts = new Map([['v', { position: vec(10, 0), rotation: 0 }]])
    const starts = new Map([['t', { position: vec(0, 0), rotation: 0 }]])
    const moves = new Map([['t', { position: vec(100, 0), rotation: 90 }]])
    const out = carryRiders(riders, riderStarts, starts, moves).get('v')!
    expect(out.position.x).toBeCloseTo(100)
    expect(out.position.y).toBeCloseTo(10)
    expect(out.rotation).toBe(90)
  })

  it('copy their riders and drop them when deleted', () => {
    const { level, table, vase } = scene()
    const created = duplicateFurniture(level, [table], vec(0, 200))
    expect(created).toHaveLength(2)
    expect(level.furniture[created[1]!]!.elevation).toBe(top())
    deleteItems(level, [{ kind: 'furniture', id: table }])
    expect(level.furniture[vase]!.elevation).toBe(0)
  })

  it('let the thing on top be picked first', () => {
    const { level, vase } = scene()
    expect(hitTest(level, [], vec(310, 300), 5)).toEqual({ kind: 'furniture', id: vase })
  })
})
