import { describe, expect, it } from 'vitest'
import { createLevel } from '../model/factory'
import type { Level } from '../model/types'
import { vec } from '../geometry/vec2'
import { addWall } from '../operations/walls'
import { updateRoom } from '../operations/rooms'
import { deriveRooms, detectFaces, interiorPoint } from './rooms'
import { computeWallOutlines } from './wallOutline'
import { snapPoint, type SnapOptions } from './snap'
import { hitTest } from './hitTest'

function rect(level: Level, x: number, y: number, w: number, h: number) {
  addWall(level, vec(x, y), vec(x + w, y))
  addWall(level, vec(x + w, y), vec(x + w, y + h))
  addWall(level, vec(x + w, y + h), vec(x, y + h))
  addWall(level, vec(x, y + h), vec(x, y))
}

describe('room detection', () => {
  it('finds one room in a closed rectangle', () => {
    const level = createLevel('L')
    rect(level, 0, 0, 400, 300)
    const faces = detectFaces(level)
    expect(faces).toHaveLength(1)
    expect(faces[0]!.area).toBe(120000)
  })

  it('splits a room with an interior wall', () => {
    const level = createLevel('L')
    rect(level, 0, 0, 400, 300)
    addWall(level, vec(200, 0), vec(200, 300))
    const areas = detectFaces(level)
      .map((f) => f.area)
      .sort()
    expect(areas).toEqual([60000, 60000])
  })

  it('finds no room in an open shape and ignores dead-end walls', () => {
    const level = createLevel('L')
    addWall(level, vec(0, 0), vec(400, 0))
    addWall(level, vec(400, 0), vec(400, 300))
    expect(detectFaces(level)).toHaveLength(0)

    rect(level, 1000, 0, 300, 300)
    addWall(level, vec(1150, 0), vec(1150, 100)) // dead end inside the room
    expect(detectFaces(level)).toHaveLength(1)
  })

  it('handles separate buildings', () => {
    const level = createLevel('L')
    rect(level, 0, 0, 100, 100)
    rect(level, 500, 0, 100, 100)
    expect(detectFaces(level)).toHaveLength(2)
  })

  it('keeps room data attached when walls move', () => {
    const level = createLevel('L')
    rect(level, 0, 0, 400, 300)
    const [room] = deriveRooms(level)
    updateRoom(level, room!, { name: 'Kitchen' })
    const again = deriveRooms(level)
    expect(again[0]!.room?.name).toBe('Kitchen')
  })

  it('places the label inside an L-shaped room', () => {
    const L = [vec(0, 0), vec(400, 0), vec(400, 50), vec(50, 50), vec(50, 400), vec(0, 400)]
    const p = interiorPoint(L)
    expect(p.x < 50 || p.y < 50).toBe(true)
  })
})

describe('wall outlines', () => {
  it('mitres an L corner so the outer faces meet', () => {
    const level = createLevel('L')
    addWall(level, vec(0, 0), vec(400, 0), { thickness: 20 })
    addWall(level, vec(400, 0), vec(400, 300), { thickness: 20 })
    const outlines = [...computeWallOutlines(level).values()]
    const horizontal = outlines.find((o) => o.start.y === 0 && o.end.y === 0)!
    const vertical = outlines.find((o) => o.start.x === 400 && o.end.x === 400)!
    // Outer corner (top-right) is shared by both walls.
    expect(horizontal.endLeft).toEqual({ x: 410, y: -10 })
    expect(vertical.startLeft).toEqual({ x: 410, y: -10 })
    // Inner corner.
    expect(horizontal.endRight).toEqual({ x: 390, y: 10 })
  })

  it('squares off free ends', () => {
    const level = createLevel('L')
    addWall(level, vec(0, 0), vec(400, 0), { thickness: 20 })
    const [o] = [...computeWallOutlines(level).values()]
    expect(o!.startLeft).toEqual({ x: 0, y: -10 })
    expect(o!.startRight).toEqual({ x: 0, y: 10 })
  })
})

describe('snapping', () => {
  const opts: SnapOptions = {
    grid: true,
    gridSize: 10,
    angle: true,
    angleStep: 15,
    objects: true,
    tolerance: 8,
  }

  it('snaps to nodes first', () => {
    const level = createLevel('L')
    addWall(level, vec(0, 0), vec(400, 0))
    const r = snapPoint(level, vec(404, 3), opts)
    expect(r.kind).toBe('node')
    expect(r.point).toEqual({ x: 400, y: 0 })
  })

  it('snaps onto walls', () => {
    const level = createLevel('L')
    addWall(level, vec(0, 0), vec(400, 0))
    const r = snapPoint(level, vec(203, 5), opts)
    expect(r.kind).toBe('wall')
    expect(r.point.x).toBeCloseTo(203)
    expect(r.point.y).toBeCloseTo(0)
  })

  it('constrains the angle and rounds the length', () => {
    const level = createLevel('L')
    const r = snapPoint(level, vec(304, 6), { ...opts, from: vec(0, 0) })
    expect(r.kind).toBe('angle')
    expect(r.point.x).toBeCloseTo(300)
    expect(r.point.y).toBeCloseTo(0)
  })

  it('snaps to the grid', () => {
    const level = createLevel('L')
    expect(snapPoint(level, vec(123, 87), opts).point).toEqual({ x: 120, y: 90 })
  })

  it('aligns with other corners', () => {
    const level = createLevel('L')
    addWall(level, vec(0, 0), vec(403, 0))
    const r = snapPoint(level, vec(405, 200), opts)
    expect(r.kind).toBe('align')
    expect(r.point).toEqual({ x: 403, y: 200 })
    expect(r.guides).toHaveLength(1)
  })
})

describe('hit testing', () => {
  it('picks nodes, walls and rooms', () => {
    const level = createLevel('L')
    rect(level, 0, 0, 400, 300)
    const rooms = deriveRooms(level)
    expect(hitTest(level, rooms, vec(1, 1), 5)?.kind).toBe('node')
    expect(hitTest(level, rooms, vec(200, 4), 5)?.kind).toBe('wall')
    expect(hitTest(level, rooms, vec(200, 150), 5)?.kind).toBe('room')
    expect(hitTest(level, rooms, vec(900, 900), 5)).toBeNull()
  })
})

describe('wall sides', () => {
  it('puts the room on the inner face of each wall', async () => {
    const { wallSideRooms } = await import('./wallSides')
    const { getWallSegment } = await import('../model/queries')
    const level = createLevel('L')
    rect(level, 0, 0, 400, 300) // drawn clockwise on screen
    addWall(level, vec(0, 500), vec(0, 600))
    const rooms = deriveRooms(level)
    const sides = wallSideRooms(level, rooms)
    const top = Object.values(level.walls).find((w) => {
      const s = getWallSegment(level, w)
      return s.start.y === 0 && s.end.y === 0
    })!
    // The top wall runs left to right; the room is below it, on its right face.
    expect(sides.get(top.id)).toEqual({ left: null, right: rooms[0]!.id })

    // Reversing the drawing direction puts the room on the left face.
    const level2 = createLevel('L2')
    addWall(level2, vec(400, 0), vec(0, 0))
    addWall(level2, vec(0, 0), vec(0, 300))
    addWall(level2, vec(0, 300), vec(400, 300))
    addWall(level2, vec(400, 300), vec(400, 0))
    const rooms2 = deriveRooms(level2)
    const top2 = Object.values(level2.walls).find((w) => {
      const s = getWallSegment(level2, w)
      return s.start.y === 0 && s.end.y === 0
    })!
    expect(wallSideRooms(level2, rooms2).get(top2.id)).toEqual({ left: rooms2[0]!.id, right: null })
  })
})

describe('door swing', () => {
  it('turns a door on an outside wall to open into the room', async () => {
    const { addOpening, swingIntoRoom } = await import('../operations/openings')
    const level = createLevel('L')
    // Drawn counter-clockwise, so each wall's right face is inside.
    addWall(level, vec(0, 0), vec(0, 300))
    addWall(level, vec(0, 300), vec(400, 300))
    addWall(level, vec(400, 300), vec(400, 0))
    addWall(level, vec(400, 0), vec(0, 0))
    const wallId = Object.keys(level.walls)[0]!
    const id = addOpening(level, { wallId, kind: 'door', catalogId: 'door', offset: 150 })!
    swingIntoRoom(level, id)
    const sides = (await import('./wallSides'))
      .wallSideRooms(level, deriveRooms(level))
      .get(wallId)!
    expect(level.openings[id]!.flipped).toBe(sides.left === null)
  })
})

describe('outlines and roofs', () => {
  it('finds the outline of a building with inner rooms', async () => {
    const { detectOutlines } = await import('./rooms')
    const { area, signedArea } = await import('../geometry/polygon')
    const level = createLevel('L')
    rect(level, 0, 0, 400, 300)
    addWall(level, vec(200, 0), vec(200, 300))
    const outlines = detectOutlines(level)
    expect(outlines).toHaveLength(1)
    expect(area(outlines[0]!)).toBe(120000)
    expect(signedArea(outlines[0]!)).toBeGreaterThan(0)
  })

  it('grows a polygon outward', async () => {
    const { offsetPolygon, area } = await import('../geometry/polygon')
    const square = [vec(0, 0), vec(100, 0), vec(100, 100), vec(0, 100)]
    const grown = offsetPolygon(square, 10)
    expect(area(grown)).toBeCloseTo(120 * 120)
    expect(grown[0]).toEqual({ x: -10, y: -10 })
  })

  it('builds a gable roof with its ridge at the expected height', async () => {
    const { buildRoofShape } = await import('./roofShape')
    const outline = [vec(0, 0), vec(800, 0), vec(800, 600), vec(0, 600)]
    const shape = buildRoofShape({
      outline,
      baseHeight: 270,
      roof: { kind: 'gable', pitch: 45, overhang: 0, thickness: 20, direction: 0 },
    })
    expect(shape.surfaces).toHaveLength(2)
    expect(shape.gables).toHaveLength(2)
    const top = Math.max(...shape.surfaces.flat().map((p) => p.z))
    expect(top).toBeCloseTo(270 + 300)
  })

  it('builds hip and shed roofs', async () => {
    const { buildRoofShape } = await import('./roofShape')
    const outline = [vec(0, 0), vec(800, 0), vec(800, 600), vec(0, 600)]
    const base = { pitch: 30, overhang: 40, thickness: 20, direction: 0 }
    const hip = buildRoofShape({ outline, baseHeight: 270, roof: { ...base, kind: 'hip' } })
    expect(hip.surfaces).toHaveLength(4)
    const shed = buildRoofShape({ outline, baseHeight: 270, roof: { ...base, kind: 'shed' } })
    expect(shed.surfaces).toHaveLength(1)
    expect(shed.gables).toHaveLength(3)
  })
})
