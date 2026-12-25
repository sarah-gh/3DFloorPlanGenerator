import { describe, expect, it } from 'vitest'
import { FINISHES } from '../model/defaults'
import { createLevel } from '../model/factory'
import { getWallLength, getWallSegment } from '../model/queries'
import type { Level } from '../model/types'
import { vec } from '../geometry/vec2'
import { addOpening } from './openings'
import { addWall, moveNode, removeWall, splitWall } from './walls'

const finishes = { left: FINISHES.interiorWall, right: FINISHES.exteriorWall }
const wall = (level: Level, x1: number, y1: number, x2: number, y2: number) =>
  addWall(level, vec(x1, y1), vec(x2, y2), finishes)

describe('wall graph', () => {
  it('joins walls that share an endpoint', () => {
    const level = createLevel('L')
    wall(level, 0, 0, 400, 0)
    wall(level, 400, 0, 400, 300)
    expect(Object.keys(level.nodes)).toHaveLength(3)
  })

  it('joins endpoints within the tolerance', () => {
    const level = createLevel('L')
    wall(level, 0, 0, 400, 0)
    wall(level, 400.5, 0.5, 400, 300)
    expect(Object.keys(level.nodes)).toHaveLength(3)
  })

  it('splits a wall when a new wall starts on it (T-junction)', () => {
    const level = createLevel('L')
    wall(level, 0, 0, 400, 0)
    wall(level, 150, 0, 150, 300)
    expect(Object.keys(level.walls)).toHaveLength(3)
    expect(Object.keys(level.nodes)).toHaveLength(4)
    const lengths = Object.values(level.walls)
      .map((w) => getWallLength(level, w))
      .sort((a, b) => a - b)
    expect(lengths).toEqual([150, 250, 300])
  })

  it('ignores zero-length and duplicate walls', () => {
    const level = createLevel('L')
    expect(wall(level, 0, 0, 0, 0)).toBeNull()
    wall(level, 0, 0, 400, 0)
    expect(wall(level, 400, 0, 0, 0)).toBeNull()
    expect(Object.keys(level.walls)).toHaveLength(1)
  })

  it('moves openings to the part of a split wall that holds them', () => {
    const level = createLevel('L')
    const id = wall(level, 0, 0, 400, 0)!
    const doorId = addOpening(level, { wallId: id, kind: 'door', catalogId: 'door', offset: 300 })!
    splitWall(level, id, vec(200, 0))
    const door = level.openings[doorId]!
    expect(door.wallId).not.toBe(id)
    expect(door.offset).toBe(100)
  })

  it('moves attached walls with a node and keeps openings inside', () => {
    const level = createLevel('L')
    const id = wall(level, 0, 0, 400, 0)!
    const windowId = addOpening(level, {
      wallId: id,
      kind: 'window',
      catalogId: 'window',
      offset: 320,
    })!
    const w = level.walls[id]!
    moveNode(level, w.endNodeId, vec(200, 0))
    expect(getWallSegment(level, w).end).toEqual({ x: 200, y: 0 })
    expect(level.openings[windowId]!.offset).toBe(140)
  })

  it('removes a wall with its openings and orphan nodes', () => {
    const level = createLevel('L')
    const a = wall(level, 0, 0, 400, 0)!
    wall(level, 400, 0, 400, 300)
    addOpening(level, { wallId: a, kind: 'door', catalogId: 'door', offset: 200 })
    removeWall(level, a)
    expect(Object.keys(level.walls)).toHaveLength(1)
    expect(Object.keys(level.nodes)).toHaveLength(2)
    expect(Object.keys(level.openings)).toHaveLength(0)
  })

  it('refuses openings wider than the wall', () => {
    const level = createLevel('L')
    const id = wall(level, 0, 0, 60, 0)!
    expect(
      addOpening(level, { wallId: id, kind: 'door', catalogId: 'door', offset: 30 }),
    ).toBeNull()
  })
})
