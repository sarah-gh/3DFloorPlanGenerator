/**
 * A small sample house: four rooms with doors and windows, to explore the editor with.
 */
import { produce } from 'immer'
import { NATURAL } from '@/core/materials/catalog'
import { createProject } from '@/core/model/factory'
import { DEFAULTS } from '@/core/model/defaults'
import { getWallSegment } from '@/core/model/queries'
import type { Level, OpeningKind, Project, Vec2 } from '@/core/model/types'
import { projectOnSegment } from '@/core/geometry/segment'
import { distance } from '@/core/geometry/vec2'
import { containsPoint } from '@/core/geometry/polygon'
import { addOpening, swingIntoRoom } from '@/core/operations/openings'
import { updateRoom } from '@/core/operations/rooms'
import { setAutoRoofKind } from '@/core/operations/roofs'
import { addWall } from '@/core/operations/walls'
import { deriveRooms } from '@/core/plan/rooms'

const EXT = DEFAULTS.exteriorWallThickness
const INT = DEFAULTS.interiorWallThickness

function wall(level: Level, a: [number, number], b: [number, number], thickness: number) {
  addWall(level, { x: a[0], y: a[1] }, { x: b[0], y: b[1] }, { thickness })
}

/** Adds an opening centered at `at`, on the wall that passes through that point. */
function opening(level: Level, kind: OpeningKind, at: Vec2, width?: number) {
  for (const w of Object.values(level.walls)) {
    const { start, end } = getWallSegment(level, w)
    const hit = projectOnSegment(at, start, end)
    if (hit.distance < 1) {
      const id = addOpening(level, {
        wallId: w.id,
        kind,
        catalogId: { door: 'door-single', window: 'window-standard', arch: 'arch-standard' }[kind],
        offset: distance(start, hit.point),
        width,
      })
      if (id) swingIntoRoom(level, id)
      return
    }
  }
}

function name(level: Level, inside: Vec2, roomName: string, floor: string) {
  const room = deriveRooms(level).find((r) => containsPoint(r.face.polygon, inside))
  if (room)
    updateRoom(level, room, { name: roomName, floor: { materialId: floor, color: NATURAL } })
}

export function createSampleHouse(): Project {
  return produce(createProject('Sample House'), (project) => {
    const level = project.levels[project.levelOrder[0]!]!

    wall(level, [0, 0], [1000, 0], EXT)
    wall(level, [1000, 0], [1000, 800], EXT)
    wall(level, [1000, 800], [0, 800], EXT)
    wall(level, [0, 800], [0, 0], EXT)
    wall(level, [450, 0], [450, 800], INT)
    wall(level, [0, 380], [450, 380], INT)
    wall(level, [450, 450], [1000, 450], INT)
    wall(level, [720, 450], [720, 800], INT)

    opening(level, 'door', { x: 220, y: 800 }, 100)
    opening(level, 'arch', { x: 220, y: 380 }, 120)
    opening(level, 'door', { x: 450, y: 620 })
    opening(level, 'door', { x: 860, y: 450 })
    opening(level, 'door', { x: 600, y: 450 })
    opening(level, 'window', { x: 220, y: 0 }, 160)
    opening(level, 'window', { x: 0, y: 590 }, 180)
    opening(level, 'window', { x: 725, y: 0 }, 200)
    opening(level, 'window', { x: 1000, y: 625 }, 120)
    opening(level, 'window', { x: 585, y: 800 }, 80)

    name(level, { x: 200, y: 200 }, 'Kitchen', 'tile-checker')
    name(level, { x: 200, y: 600 }, 'Living Room', 'wood-parquet')
    name(level, { x: 700, y: 200 }, 'Bedroom', 'wood-laminate')
    name(level, { x: 600, y: 600 }, 'Bathroom', 'tile-diagonal')
    name(level, { x: 850, y: 600 }, 'Study', 'wood-planks')

    setAutoRoofKind(level, 'hip')
  })
}
