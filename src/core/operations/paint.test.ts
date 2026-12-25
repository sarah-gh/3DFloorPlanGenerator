import { describe, expect, it } from 'vitest'
import { createLevel, createProject } from '../model/factory'
import type { Level, Project } from '../model/types'
import { vec } from '../geometry/vec2'
import { HOUSE_STYLES, applyStyle } from '../materials/styles'
import { finishDisplayColor, getMaterial, multiplyHex } from '../materials/catalog'
import { deriveRooms } from '../plan/rooms'
import { wallSideAt, wallSideRooms } from '../plan/wallSides'
import { paint, paintTargetAt, readFinish, wallFacesOf, type PaintContext } from './paint'
import { setAutoRoofKind } from './roofs'
import { addWall } from './walls'

/** Two 4 m rooms side by side: x 0..400 and 400..800, y 0..400. */
function twoRooms(): Level {
  const level = createLevel('L')
  const box = (x0: number, x1: number) => {
    addWall(level, vec(x0, 0), vec(x1, 0))
    addWall(level, vec(x1, 0), vec(x1, 400))
    addWall(level, vec(x1, 400), vec(x0, 400))
    addWall(level, vec(x0, 400), vec(x0, 0))
  }
  box(0, 400)
  box(400, 800)
  return level
}

const context = (level: Level, project: Project = createProject()): PaintContext => {
  const rooms = deriveRooms(level)
  return { rooms, sides: wallSideRooms(level, rooms), settings: project.settings }
}

const red = { materialId: 'paint', color: '#ff0000' }

describe('wallSideAt', () => {
  it('agrees with the room on each face', () => {
    const level = twoRooms()
    const ctx = context(level)
    for (const wall of Object.values(level.walls)) {
      const rooms = ctx.sides.get(wall.id)!
      for (const room of ctx.rooms) {
        const side = wallSideAt(level, wall, room.labelPoint)
        if (rooms.left === room.id) expect(side).toBe('left')
        if (rooms.right === room.id) expect(side).toBe('right')
      }
    }
  })
})

describe('paint', () => {
  it('paints one wall face', () => {
    const level = twoRooms()
    const ctx = context(level)
    const wall = Object.values(level.walls)[0]!
    expect(paint(level, { kind: 'wall-face', wallId: wall.id, side: 'left' }, red, ctx)).toBe(true)
    expect(level.walls[wall.id]!.left).toEqual(red)
    expect(level.walls[wall.id]!.right).toBeNull()
  })

  it('paints every face of one room, and only those', () => {
    const level = twoRooms()
    const ctx = context(level)
    const room = ctx.rooms[0]!
    const target = { kind: 'room-walls' as const, roomKey: room.key }
    const faces = wallFacesOf(target, ctx)
    expect(faces).toHaveLength(4)
    paint(level, target, red, ctx)
    const painted = Object.values(level.walls).flatMap((w) =>
      (['left', 'right'] as const).filter((s) => w[s] !== null).map((s) => ({ w, s })),
    )
    expect(painted).toHaveLength(4)
    for (const { w, s } of painted) expect(ctx.sides.get(w.id)![s]).toBe(room.id)
  })

  it('paints the outside with a null room', () => {
    const level = twoRooms()
    const ctx = context(level)
    // Six outer wall pieces face outside; the shared middle wall does not.
    expect(wallFacesOf({ kind: 'room-walls', roomKey: null }, ctx)).toHaveLength(6)
  })

  it('paints floors and ceilings, creating the room record', () => {
    const level = twoRooms()
    const ctx = context(level)
    const room = ctx.rooms[0]!
    expect(room.room).toBeNull()
    const tile = { materialId: 'tile-checker', color: '#ffffff' }
    paint(level, { kind: 'floor', roomKey: room.key }, tile, ctx)
    // Painting created the Room record (a new id), but the key still finds the room.
    const again = context(level)
    expect(again.rooms[0]!.id).not.toBe(room.id)
    paint(level, { kind: 'ceiling', roomKey: room.key }, red, again)
    const record = Object.values(level.rooms)[0]!
    expect(record.floor).toEqual(tile)
    expect(record.ceiling).toEqual({ enabled: true, finish: red })
  })

  it('paints the roof only when there is one', () => {
    const level = twoRooms()
    expect(paint(level, { kind: 'roof' }, red, context(level))).toBe(false)
    setAutoRoofKind(level, 'gable')
    expect(paint(level, { kind: 'roof' }, red, context(level))).toBe(true)
    expect(readFinish(level, { kind: 'roof' }, context(level))).toEqual(red)
  })

  it('reads the default finish of an unpainted face', () => {
    const project = createProject()
    const level = twoRooms()
    const ctx = context(level, project)
    const outside = wallFacesOf({ kind: 'room-walls', roomKey: null }, ctx)[0]!
    expect(readFinish(level, { kind: 'wall-face', ...outside }, ctx)).toEqual(
      project.settings.exteriorFinish,
    )
  })
})

describe('paintTargetAt', () => {
  it('finds the face on the pointer side, the whole room with shift, and floors', () => {
    const level = twoRooms()
    const ctx = context(level)
    const left = ctx.rooms.find((r) => r.labelPoint.x < 400)!
    // Just inside the left room, on its top wall.
    const t = paintTargetAt(level, ctx, vec(200, 4), 2)!
    expect(t.kind).toBe('wall-face')
    if (t.kind === 'wall-face') expect(ctx.sides.get(t.wallId)![t.side]).toBe(left.id)
    expect(paintTargetAt(level, ctx, vec(200, 4), 2, true)).toEqual({
      kind: 'room-walls',
      roomKey: left.key,
    })
    // Just outside the top wall.
    expect(paintTargetAt(level, ctx, vec(200, -4), 2, true)).toEqual({
      kind: 'room-walls',
      roomKey: null,
    })
    expect(paintTargetAt(level, ctx, vec(200, 200), 2)).toEqual({
      kind: 'floor',
      roomKey: left.key,
    })
    expect(paintTargetAt(level, ctx, vec(2000, 200), 2)).toBeNull()
  })
})

describe('styles', () => {
  it('sets defaults, clears face finishes and uses wet-room floors', () => {
    const project = createProject()
    const level = project.levels[project.levelOrder[0]!]!
    Object.assign(level, twoRooms(), { id: level.id })
    const ctx = context(level, project)
    paint(level, { kind: 'room-walls', roomKey: ctx.rooms[0]!.key }, red, ctx)
    const style = HOUSE_STYLES.find((s) => s.id === 'cottage')!
    // Name one room a bathroom first.
    const bath = deriveRooms(level)[1]!
    level.rooms['bath'] = {
      id: 'bath',
      name: 'Bathroom',
      anchor: bath.labelPoint,
      floor: { materialId: 'paint', color: '#000000' },
      ceiling: { enabled: false, finish: red },
    }
    applyStyle(project, style)
    expect(project.settings.exteriorFinish).toEqual(style.exterior)
    for (const w of Object.values(level.walls)) expect([w.left, w.right]).toEqual([null, null])
    const records = Object.values(level.rooms)
    expect(records).toHaveLength(2)
    expect(level.rooms['bath']!.floor).toEqual(style.wetFloor)
    expect(level.rooms['bath']!.ceiling.enabled).toBe(false)
    expect(records.find((r) => r.id !== 'bath')!.floor).toEqual(style.floor)
  })
})

describe('catalog', () => {
  it('falls back to paint for unknown ids', () => {
    expect(getMaterial('wood-oak').id).toBe('paint')
  })
  it('shows colorable finishes in their color and natural ones as a tinted swatch', () => {
    expect(finishDisplayColor({ materialId: 'stucco', color: '#123456' })).toBe('#123456')
    expect(finishDisplayColor({ materialId: 'brick-red', color: '#ffffff' })).toBe('#6d5851')
    expect(multiplyHex('#808080', '#ff0000')).toBe('#800000')
  })
})
