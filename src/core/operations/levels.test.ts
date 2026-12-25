import { describe, expect, it } from 'vitest'
import { createProject } from '../model/factory'
import { vec } from '../geometry/vec2'
import type { Level, Project } from '../model/types'
import { deriveRooms, detectOutlines } from '../plan/rooms'
import { hitTest } from '../plan/hitTest'
import { addArea, moveArea } from './areas'
import { deleteItems } from './delete'
import { addLevelAbove, levelName, removeLevel, setLevelWallHeight, storeyHeight } from './levels'
import { addStair, stairFootprint, stairSteps } from './stairs'
import { addWall } from './walls'

const ground = (p: Project): Level => p.levels[p.levelOrder[0]!]!

/** A 400 x 300 box with one inside wall splitting it in two rooms. */
function house(): Project {
  const p = createProject('Test')
  const lv = ground(p)
  for (const [a, b] of [
    [vec(0, 0), vec(400, 0)],
    [vec(400, 0), vec(400, 300)],
    [vec(400, 300), vec(0, 300)],
    [vec(0, 300), vec(0, 0)],
    [vec(200, 0), vec(200, 300)],
  ] as const)
    addWall(lv, a, b, { thickness: 20, height: lv.wallHeight })
  // Replace the roof a new project starts with by one with a known id.
  lv.roofs = {}
  lv.roofs.r = {
    id: 'r',
    kind: 'gable',
    outline: [],
    pitch: 30,
    overhang: 40,
    thickness: 20,
    direction: 0,
    finish: { materialId: 'roof-clay', color: '#ffffff' },
  }
  return p
}

describe('levels', () => {
  it('names levels from the ground up', () => {
    expect(levelName(0)).toBe('Ground Floor')
    expect(levelName(1)).toBe('First Floor')
    expect(levelName(9)).toBe('Floor 9')
  })

  it('adds a floor on top of the walls below, taking the roof and the outer walls', () => {
    const p = house()
    const id = addLevelAbove(p, p.levelOrder[0]!, { copyOuterWalls: true })
    const upper = p.levels[id]!
    expect(p.levelOrder).toEqual([p.levelOrder[0], id])
    expect(upper.name).toBe('First Floor')
    expect(upper.elevation).toBe(ground(p).wallHeight)
    expect(Object.keys(upper.roofs)).toEqual(['r'])
    expect(Object.keys(ground(p).roofs)).toEqual([])
    // The inside wall is not copied: one room upstairs.
    expect(deriveRooms(upper)).toHaveLength(1)
    expect(storeyHeight(p, p.levelOrder[0]!)).toBe(ground(p).wallHeight)
  })

  it('moves the floors above when a wall height changes', () => {
    const p = house()
    const first = addLevelAbove(p, p.levelOrder[0]!)
    const second = addLevelAbove(p, first)
    setLevelWallHeight(p, p.levelOrder[0]!, 300)
    expect(p.levels[first]!.elevation).toBe(300)
    expect(p.levels[second]!.elevation).toBe(300 + p.levels[first]!.wallHeight)
    expect(Object.values(ground(p).walls).every((w) => w.height === 300)).toBe(true)
  })

  it('removes a level, giving its roof back to the new top, but never the last one', () => {
    const p = house()
    const first = addLevelAbove(p, p.levelOrder[0]!)
    expect(removeLevel(p, first)).toBe(true)
    expect(p.levelOrder).toHaveLength(1)
    expect(Object.keys(ground(p).roofs)).toEqual(['r'])
    expect(removeLevel(p, p.levelOrder[0]!)).toBe(false)
  })
})

describe('fences', () => {
  it('enclose no rooms and are not part of the building outline', () => {
    const p = house()
    const lv = ground(p)
    const before = deriveRooms(lv).length
    for (const [a, b] of [
      [vec(-300, -300), vec(700, -300)],
      [vec(700, -300), vec(700, 600)],
      [vec(700, 600), vec(-300, 600)],
      [vec(-300, 600), vec(-300, -300)],
    ] as const)
      addWall(lv, a, b, { thickness: 6, kind: 'fence' })
    expect(deriveRooms(lv)).toHaveLength(before)
    expect(detectOutlines(lv)).toHaveLength(1)
  })
})

describe('stairs', () => {
  it('splits the climb into steps no taller than 18 cm', () => {
    expect(stairSteps(270)).toEqual({ count: 15, riser: 18 })
    expect(stairSteps(280).count).toBe(16)
    expect(stairSteps(280).riser).toBeCloseTo(17.5)
  })

  it('has a footprint, is found by hit testing and can be deleted', () => {
    const p = house()
    const lv = ground(p)
    const id = addStair(lv, vec(100, 150), 90, { width: 100, length: 240 })
    const [topLeft] = stairFootprint(lv.stairs[id]!)
    // Turned a quarter: the flight runs along x and climbs toward +x.
    expect(topLeft!.x).toBeCloseTo(220)
    expect(topLeft!.y).toBeCloseTo(100)
    expect(hitTest(lv, deriveRooms(lv), vec(60, 150), 2)).toEqual({ kind: 'stair', id })
    deleteItems(lv, [{ kind: 'stair', id }])
    expect(lv.stairs).toEqual({})
  })
})

describe('outdoor areas', () => {
  it('stores points clockwise, moves, and is hit outside the house', () => {
    const p = house()
    const lv = ground(p)
    const counter = [vec(500, 0), vec(500, 200), vec(700, 200), vec(700, 0)]
    const id = addArea(lv, counter, { materialId: 'grass', color: '#ffffff' }, 'Lawn')!
    expect(lv.areas[id]!.points).toEqual([vec(700, 0), vec(700, 200), vec(500, 200), vec(500, 0)])
    expect(hitTest(lv, deriveRooms(lv), vec(600, 100), 2)).toEqual({ kind: 'area', id })
    moveArea(lv, id, lv.areas[id]!.points, vec(10, 0))
    expect(lv.areas[id]!.points[0]).toEqual(vec(710, 0))
    expect(addArea(lv, [vec(0, 0), vec(1, 0), vec(2, 0)], lv.areas[id]!.finish, 'x')).toBeNull()
  })
})
