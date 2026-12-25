import { describe, expect, it } from 'vitest'
import { createLevel } from '../model/factory'
import { getWallLength, getWallSegment } from '../model/queries'
import type { Level } from '../model/types'
import { vec } from '../geometry/vec2'
import { addOpening, openingFits, updateOpening } from './openings'
import {
  addWall,
  mergeNodes,
  moveNode,
  removeWall,
  setWallLength,
  splitWall,
  updateWall,
} from './walls'

const wall = (level: Level, x1: number, y1: number, x2: number, y2: number) =>
  addWall(level, vec(x1, y1), vec(x2, y2))
const lengths = (level: Level) =>
  Object.values(level.walls)
    .map((w) => getWallLength(level, w))
    .sort((a, b) => a - b)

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
    expect(Object.keys(level.nodes)).toHaveLength(4)
    expect(lengths(level)).toEqual([150, 250, 300])
  })

  it('splits both walls where they cross', () => {
    const level = createLevel('L')
    wall(level, 0, 100, 400, 100)
    const created = wall(level, 200, 0, 200, 300)
    expect(created).toHaveLength(2)
    expect(lengths(level)).toEqual([100, 200, 200, 200])
    expect(Object.keys(level.nodes)).toHaveLength(5)
  })

  it('does not duplicate an overlapping collinear wall', () => {
    const level = createLevel('L')
    wall(level, 0, 0, 400, 0)
    wall(level, 200, 0, 600, 0)
    expect(lengths(level)).toEqual([200, 200, 200])
  })

  it('ignores zero-length and duplicate walls', () => {
    const level = createLevel('L')
    expect(wall(level, 0, 0, 0, 0)).toEqual([])
    wall(level, 0, 0, 400, 0)
    expect(wall(level, 400, 0, 0, 0)).toEqual([])
    expect(Object.keys(level.walls)).toHaveLength(1)
  })

  it('moves openings to the part of a split wall that holds them', () => {
    const level = createLevel('L')
    const [id] = wall(level, 0, 0, 400, 0)
    const doorId = addOpening(level, { wallId: id!, kind: 'door', catalogId: 'door', offset: 300 })!
    splitWall(level, id!, vec(200, 0))
    const door = level.openings[doorId]!
    expect(door.wallId).not.toBe(id)
    expect(door.offset).toBe(100)
  })

  it('moves attached walls with a node and keeps openings inside', () => {
    const level = createLevel('L')
    const [id] = wall(level, 0, 0, 400, 0)
    const windowId = addOpening(level, {
      wallId: id!,
      kind: 'window',
      catalogId: 'window',
      offset: 320,
    })!
    const w = level.walls[id!]!
    moveNode(level, w.endNodeId, vec(200, 0))
    expect(getWallSegment(level, w).end).toEqual({ x: 200, y: 0 })
    expect(level.openings[windowId]!.offset).toBe(140)
  })

  it('sets a wall length by moving its end node', () => {
    const level = createLevel('L')
    const [id] = wall(level, 0, 0, 300, 400)
    setWallLength(level, id!, 250)
    expect(getWallSegment(level, level.walls[id!]!).end).toEqual({ x: 150, y: 200 })
  })

  it('merges nodes to close a shape', () => {
    const level = createLevel('L')
    const [a] = wall(level, 0, 0, 100, 0)
    wall(level, 100, 0, 100, 100)
    const [c] = wall(level, 100, 100, 0, 90)
    mergeNodes(level, level.walls[c!]!.endNodeId, level.walls[a!]!.startNodeId)
    expect(Object.keys(level.walls)).toHaveLength(3)
    expect(Object.keys(level.nodes)).toHaveLength(3)
  })

  it('drops a wall that becomes a duplicate when nodes merge', () => {
    const level = createLevel('L')
    const [a] = wall(level, 0, 0, 100, 0)
    const [b] = wall(level, 100, 0, 100, 100)
    mergeNodes(level, level.walls[b!]!.endNodeId, level.walls[a!]!.startNodeId)
    expect(Object.keys(level.walls)).toHaveLength(1)
    expect(Object.keys(level.nodes)).toHaveLength(2)
  })

  it('removes a wall with its openings and orphan nodes', () => {
    const level = createLevel('L')
    const [a] = wall(level, 0, 0, 400, 0)
    wall(level, 400, 0, 400, 300)
    addOpening(level, { wallId: a!, kind: 'door', catalogId: 'door', offset: 200 })
    removeWall(level, a!)
    expect(Object.keys(level.walls)).toHaveLength(1)
    expect(Object.keys(level.nodes)).toHaveLength(2)
    expect(Object.keys(level.openings)).toHaveLength(0)
  })
})

describe('openings', () => {
  it('refuses openings wider than the wall', () => {
    const level = createLevel('L')
    const [id] = wall(level, 0, 0, 60, 0)
    expect(
      addOpening(level, { wallId: id!, kind: 'door', catalogId: 'door', offset: 30 }),
    ).toBeNull()
  })

  it('checks overlap with other openings', () => {
    const level = createLevel('L')
    const [id] = wall(level, 0, 0, 500, 0)
    addOpening(level, { wallId: id!, kind: 'door', catalogId: 'door', offset: 100, width: 90 })
    expect(openingFits(level, id!, 150, 90)).toBe(false)
    expect(openingFits(level, id!, 190, 90)).toBe(true)
    expect(openingFits(level, id!, 480, 90)).toBe(false)
  })

  it('keeps windows below the top of the wall', () => {
    const level = createLevel('L')
    const [id] = wall(level, 0, 0, 500, 0)
    const win = addOpening(level, {
      wallId: id!,
      kind: 'window',
      catalogId: 'window-round',
      offset: 250,
      width: 200,
      height: 70,
      sillHeight: 130,
    })!
    // A taller style on the same sill would poke out of the wall: the sill comes down.
    updateOpening(level, win, { height: 160 })
    expect(level.openings[win]).toMatchObject({ height: 160, sillHeight: 110 })
    // Lower walls cut what no longer fits.
    updateWall(level, id!, { height: 150 })
    expect(level.openings[win]).toMatchObject({ height: 150, sillHeight: 0 })
  })
})
