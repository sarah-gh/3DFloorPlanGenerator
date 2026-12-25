import { describe, expect, it } from 'vitest'
import { createLevel } from '../model/factory'
import { vec } from '../geometry/vec2'
import { addWall } from '../operations/walls'
import { addFurniture, duplicateFurniture, updateFurniture } from '../operations/furniture'
import { hitTest, itemsInRect } from '../plan/hitTest'
import { FURNITURE, footprintSize, getFurniture } from './catalog'
import { blockedByWall, footprint, planFurnitureMove, rotate, snapFurniture } from './placement'

// Sofa: wide and shallow; mirror: a wall item; ceiling lamp: a ceiling item.
const SOFA = 'sofa-3-leather'
const MIRROR = 'mirror'
const LAMP = 'ceiling-lamp'

/** A 400 x 300 room with 20 cm walls; centerlines on the rectangle (0,0)-(400,300). */
function room() {
  const level = createLevel('L')
  addWall(level, vec(0, 0), vec(400, 0), { thickness: 20 })
  addWall(level, vec(400, 0), vec(400, 300), { thickness: 20 })
  addWall(level, vec(400, 300), vec(0, 300), { thickness: 20 })
  addWall(level, vec(0, 300), vec(0, 0), { thickness: 20 })
  return level
}

const near = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  expect(a.x).toBeCloseTo(b.x, 4)
  expect(a.y).toBeCloseTo(b.y, 4)
}

describe('furniture catalog', () => {
  it('has unique ids and sensible sizes', () => {
    expect(new Set(FURNITURE.map((d) => d.id)).size).toBe(FURNITURE.length)
    for (const d of FURNITURE) {
      // Trees may be taller than a room.
      const max = d.category === 'garden' ? 800 : 400
      expect(
        d.size.every((v) => v > 0 && v < max),
        d.id,
      ).toBe(true)
      expect(d.credit.license).toBeTruthy()
    }
  })

  it('gives every lamp a light inside its own box', () => {
    const lamps = FURNITURE.filter((d) => d.light)
    expect(lamps.length).toBeGreaterThanOrEqual(8)
    for (const d of lamps) {
      const [x, y, z] = d.light!.at
      const [w, depth, h] = d.size
      expect(Math.abs(x) <= w / 2 && Math.abs(y) <= depth / 2 && z >= 0 && z <= h, d.id).toBe(true)
      expect(d.light!.power).toBeGreaterThan(0)
    }
  })

  it('knows the test items', () => {
    expect(getFurniture(SOFA)?.placement).toBe('floor')
    expect(getFurniture(MIRROR)?.placement).toBe('wall')
    expect(getFurniture(LAMP)?.placement).toBe('ceiling')
  })
})

describe('footprint', () => {
  it('rotates clockwise on screen', () => {
    near(rotate(vec(1, 0), 90), vec(0, 1))
    near(rotate(vec(0, -1), 90), vec(1, 0))
  })

  it('is the item rectangle around its position', () => {
    const { width, depth } = footprintSize(SOFA)
    const [backLeft, , frontRight] = footprint(SOFA, vec(100, 100), 0)
    near(backLeft!, vec(100 - width / 2, 100 - depth / 2))
    near(frontRight!, vec(100 + width / 2, 100 + depth / 2))
  })
})

describe('snapping', () => {
  const options = { tolerance: 30, grid: 10 }

  it('pushes a floor item back against the nearest wall, facing into the room', () => {
    const level = room()
    const { depth } = footprintSize(SOFA)
    // Near the top wall (inner face at y = 10).
    const top = snapFurniture(level, SOFA, vec(200, 10 + depth / 2 + 15), 123, options)
    expect(top.wallId).not.toBeNull()
    near(top.position, vec(200, 10 + depth / 2))
    expect(top.rotation).toBeCloseTo(0)
    // Near the right wall (inner face at x = 390): back faces +x, a quarter turn clockwise.
    const right = snapFurniture(level, SOFA, vec(390 - depth / 2 - 5, 150), 0, options)
    near(right.position, vec(390 - depth / 2, 150))
    expect(right.rotation).toBeCloseTo(90)
    // Near the bottom wall: back faces +y.
    const bottom = snapFurniture(level, SOFA, vec(200, 290 - depth / 2), 0, options)
    expect(bottom.rotation).toBeCloseTo(180)
  })

  it('places freely on the grid away from walls, keeping the rotation', () => {
    const level = room()
    const s = snapFurniture(level, SOFA, vec(203, 151), 45, options)
    expect(s.wallId).toBeNull()
    near(s.position, vec(200, 150))
    expect(s.rotation).toBe(45)
  })

  it('always hangs wall items on a wall', () => {
    const level = room()
    const s = snapFurniture(level, MIRROR, vec(60, 150), 0, options)
    expect(s.wallId).not.toBeNull()
    expect(s.rotation).toBeCloseTo(270)
    expect(s.position.x).toBeCloseTo(10 + footprintSize(MIRROR).depth / 2)
  })

  it('never snaps ceiling items to walls', () => {
    const level = room()
    expect(snapFurniture(level, LAMP, vec(15, 150), 0, options).wallId).toBeNull()
  })
})

describe('wall collisions', () => {
  it('allows an item touching a wall but not one crossing it', () => {
    const level = room()
    const { depth } = footprintSize(SOFA)
    expect(blockedByWall(level, SOFA, vec(200, 10 + depth / 2), 0)).toBe(false)
    expect(blockedByWall(level, SOFA, vec(200, depth / 2), 0)).toBe(true)
    expect(blockedByWall(level, SOFA, vec(200, 150), 0)).toBe(false)
  })

  it('ignores wall and ceiling items', () => {
    const level = room()
    expect(blockedByWall(level, MIRROR, vec(0, 150), 90)).toBe(false)
    expect(blockedByWall(level, LAMP, vec(0, 0), 0)).toBe(false)
  })
})

describe('furniture operations', () => {
  it('sets the starting height from the placement', () => {
    const level = room()
    const sofa = addFurniture(level, SOFA, vec(200, 150))
    const mirror = addFurniture(level, MIRROR, vec(20, 150), 90)
    const lamp = addFurniture(level, LAMP, vec(200, 150))
    expect(level.furniture[sofa]!.elevation).toBe(0)
    expect(level.furniture[mirror]!.elevation).toBe(getFurniture(MIRROR)!.elevation)
    expect(level.furniture[lamp]!.elevation).toBeCloseTo(
      level.wallHeight - footprintSize(LAMP).height,
    )
  })

  it('keeps rotation in [0, 360) and elevation above 0', () => {
    const level = room()
    const id = addFurniture(level, SOFA, vec(200, 150), -90)
    expect(level.furniture[id]!.rotation).toBe(270)
    updateFurniture(level, id, { rotation: 450, elevation: -5 })
    expect(level.furniture[id]!.rotation).toBe(90)
    expect(level.furniture[id]!.elevation).toBe(0)
  })

  it('duplicates with an offset', () => {
    const level = room()
    const id = addFurniture(level, SOFA, vec(200, 150), 30)
    const [copy] = duplicateFurniture(level, [id], vec(20, 20))
    expect(copy).not.toBe(id)
    near(level.furniture[copy!]!.position, vec(220, 170))
    expect(level.furniture[copy!]!.rotation).toBe(30)
    expect(level.furniture[id]!.position).toEqual(vec(200, 150))
  })

  it('is found by hit testing and box selection, smallest first', () => {
    const level = room()
    const sofa = addFurniture(level, SOFA, vec(200, 150))
    const rug = addFurniture(level, 'rug', vec(200, 150))
    expect(hitTest(level, [], vec(200, 150), 2)).toEqual({ kind: 'furniture', id: sofa })
    expect(hitTest(level, [], vec(200, 150 + footprintSize(SOFA).depth / 2 + 5), 2)).toEqual({
      kind: 'furniture',
      id: rug,
    })
    const boxed = itemsInRect(level, vec(150, 100), vec(250, 200)).filter(
      (h) => h.kind === 'furniture',
    )
    expect(boxed).toHaveLength(2)
  })
})

describe('dragging furniture', () => {
  const options = { tolerance: 30, grid: 10 }

  it('snaps a single item against walls and keeps the extra turn otherwise', () => {
    const level = room()
    const id = addFurniture(level, SOFA, vec(200, 150))
    const starts = new Map([[id, { position: vec(200, 150), rotation: 0 }]])
    const free = planFurnitureMove(level, starts, vec(12, 3), 90, options)
    expect(free.moves.get(id)).toMatchObject({ position: vec(210, 150), rotation: 90 })
    const { depth } = footprintSize(SOFA)
    const toWall = planFurnitureMove(level, starts, vec(0, 10 + depth / 2 + 5 - 150), 0, options)
    near(toWall.moves.get(id)!.position, vec(200, 10 + depth / 2))
    expect(toWall.blocked).toBe(false)
  })

  it('moves several items together on the grid and reports walls in the way', () => {
    const level = room()
    const a = addFurniture(level, 'side-table', vec(100, 150))
    const b = addFurniture(level, 'side-table', vec(160, 150))
    const starts = new Map([
      [a, { position: vec(100, 150), rotation: 0 }],
      [b, { position: vec(160, 150), rotation: 0 }],
    ])
    const moved = planFurnitureMove(level, starts, vec(14, -6), 0, options)
    expect(moved.moves.get(a)!.position).toEqual(vec(110, 140))
    expect(moved.moves.get(b)!.position).toEqual(vec(170, 140))
    expect(moved.blocked).toBe(false)
    expect(planFurnitureMove(level, starts, vec(-100, 0), 0, options).blocked).toBe(true)
  })
})
