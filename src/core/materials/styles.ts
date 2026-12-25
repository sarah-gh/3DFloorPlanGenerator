/**
 * Whole-house looks: one click sets the outside and inside walls, floors, ceilings and roof.
 */
import type { Level, Project, SurfaceFinish } from '../model/types'
import { deriveRooms } from '../plan/rooms'
import { getAutoRoof } from '../operations/roofs'
import { updateRoom } from '../operations/rooms'
import { NATURAL } from './catalog'

export interface HouseStyle {
  id: string
  name: string
  exterior: SurfaceFinish
  interior: SurfaceFinish
  floor: SurfaceFinish
  /** Floor for kitchens, bathrooms and other wet rooms. */
  wetFloor: SurfaceFinish
  ceiling: SurfaceFinish
  roof: SurfaceFinish
}

const f = (materialId: string, color = NATURAL): SurfaceFinish => ({ materialId, color })

export const HOUSE_STYLES: readonly HouseStyle[] = [
  {
    id: 'modern',
    name: 'Modern white',
    exterior: f('stucco', '#f2f0ec'),
    interior: f('paint', '#f7f4ee'),
    floor: f('wood-laminate'),
    wetFloor: f('terrazzo'),
    ceiling: f('paint', '#ffffff'),
    roof: f('roof-grey-tiles'),
  },
  {
    id: 'cottage',
    name: 'Brick cottage',
    exterior: f('brick-red'),
    interior: f('paint', '#efe9df'),
    floor: f('wood-planks'),
    wetFloor: f('tile-checker'),
    ceiling: f('paint', '#f7f4ee'),
    roof: f('roof-clay'),
  },
  {
    id: 'mediterranean',
    name: 'Mediterranean',
    exterior: f('stucco', '#f3dfc4'),
    interior: f('plaster', '#f4eee4'),
    floor: f('tile-terracotta'),
    wetFloor: f('tile-diagonal'),
    ceiling: f('plaster', '#f7f4ee'),
    roof: f('roof-clay'),
  },
  {
    id: 'stone',
    name: 'Stone farmhouse',
    exterior: f('stone-rustic'),
    interior: f('plaster', '#ece6dc'),
    floor: f('wood-dark'),
    wetFloor: f('marble'),
    ceiling: f('paint', '#f4f2ee'),
    roof: f('roof-slate'),
  },
  {
    id: 'industrial',
    name: 'Industrial',
    exterior: f('concrete', '#a7a399'),
    interior: f('paint', '#dcd6cc'),
    floor: f('concrete', '#9a968d'),
    wetFloor: f('tile-checker'),
    ceiling: f('concrete', '#c9c5bc'),
    roof: f('roof-metal'),
  },
]

const WET_ROOM = /bath|kitchen|wc|toilet|shower|laundry|utility/i

/**
 * Applies a style to every level: sets the default inside and outside wall finishes, clears
 * per-face finishes so the defaults show, and sets every room's floor and ceiling and the
 * roof.
 */
export function applyStyle(project: Project, style: HouseStyle) {
  project.settings.exteriorFinish = { ...style.exterior }
  project.settings.interiorFinish = { ...style.interior }
  for (const id of project.levelOrder) applyStyleToLevel(project.levels[id]!, style)
}

function applyStyleToLevel(level: Level, style: HouseStyle) {
  for (const wall of Object.values(level.walls)) {
    wall.left = null
    wall.right = null
  }
  for (const room of deriveRooms(level)) {
    const name = room.room?.name ?? ''
    updateRoom(level, room, {
      floor: { ...(WET_ROOM.test(name) ? style.wetFloor : style.floor) },
      ceiling: { enabled: room.room?.ceiling.enabled ?? true, finish: { ...style.ceiling } },
    })
  }
  const roof = getAutoRoof(level)
  if (roof) roof.finish = { ...style.roof }
}
