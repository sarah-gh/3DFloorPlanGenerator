/**
 * Floors of the house. Levels are stacked bottom to top in `project.levelOrder`; each level's
 * floor sits on top of the walls of the level below, so elevations follow wall heights.
 */
import { createLevel } from '../model/factory'
import { getWallSegment } from '../model/queries'
import type { Id, Level, Project } from '../model/types'
import { deriveRooms } from '../plan/rooms'
import { wallSideRooms } from '../plan/wallSides'
import { addWall, clampOpenings } from './walls'

const ORDINALS = ['Ground', 'First', 'Second', 'Third', 'Fourth', 'Fifth']

/** Name for the level at `index` from the bottom: "Ground Floor", "First Floor", ... */
export const levelName = (index: number): string =>
  index < ORDINALS.length ? `${ORDINALS[index]} Floor` : `Floor ${index}`

/** Puts each level's floor on top of the walls below it. The bottom level keeps its height. */
export function restackLevels(project: Project): void {
  const order = project.levelOrder
  for (let i = 1; i < order.length; i++) {
    const below = project.levels[order[i - 1]!]!
    project.levels[order[i]!]!.elevation = below.elevation + below.wallHeight
  }
}

export const levelAbove = (project: Project, id: Id): Level | null => {
  const i = project.levelOrder.indexOf(id)
  const above = i >= 0 ? project.levelOrder[i + 1] : undefined
  return above ? project.levels[above]! : null
}

export const levelBelow = (project: Project, id: Id): Level | null => {
  const i = project.levelOrder.indexOf(id)
  const below = i > 0 ? project.levelOrder[i - 1] : undefined
  return below ? project.levels[below]! : null
}

/** Height from a level's floor to the floor above it (or to its ceiling, at the top). */
export function storeyHeight(project: Project, id: Id): number {
  const level = project.levels[id]!
  const above = levelAbove(project, id)
  return above ? above.elevation - level.elevation : level.wallHeight
}

/** Copies the outside walls of `from` (walls with no room on one side) onto `to`. */
function copyOuterWalls(from: Level, to: Level): void {
  const sides = wallSideRooms(from, deriveRooms(from))
  for (const wall of Object.values(from.walls)) {
    if (wall.kind === 'fence') continue
    const s = sides.get(wall.id)
    if (s && s.left && s.right) continue
    const { start, end } = getWallSegment(from, wall)
    addWall(to, start, end, {
      thickness: wall.thickness,
      height: to.wallHeight,
      kind: wall.kind,
      left: wall.left,
      right: wall.right,
    })
  }
}

export interface NewLevelOptions {
  /** Copy the outside walls of the level below. */
  copyOuterWalls?: boolean
}

/**
 * Adds a level directly above `belowId`. When it becomes the top level it takes over the
 * roofs of the level below, so the roof stays on top of the house. Returns the new id.
 */
export function addLevelAbove(project: Project, belowId: Id, options: NewLevelOptions = {}): Id {
  const below = project.levels[belowId]
  if (!below) throw new Error(`Level ${belowId} not found`)
  const index = project.levelOrder.indexOf(belowId) + 1
  const level = createLevel(levelName(index), below.elevation + below.wallHeight)
  level.wallHeight = below.wallHeight
  if (options.copyOuterWalls) copyOuterWalls(below, level)
  if (index === project.levelOrder.length) {
    level.roofs = below.roofs
    below.roofs = {}
  }
  project.levels[level.id] = level
  project.levelOrder.splice(index, 0, level.id)
  restackLevels(project)
  return level.id
}

/**
 * Removes a level and everything on it. The last level cannot be removed. If the removed
 * level was the top one, its roofs move down to the new top level.
 */
export function removeLevel(project: Project, id: Id): boolean {
  if (project.levelOrder.length <= 1 || !project.levels[id]) return false
  const wasTop = project.levelOrder[project.levelOrder.length - 1] === id
  const roofs = project.levels[id]!.roofs
  project.levelOrder = project.levelOrder.filter((l) => l !== id)
  delete project.levels[id]
  if (wasTop && Object.keys(roofs).length > 0) {
    const top = project.levels[project.levelOrder[project.levelOrder.length - 1]!]!
    if (Object.keys(top.roofs).length === 0) top.roofs = roofs
  }
  restackLevels(project)
  return true
}

/**
 * Changes a level's wall height. Full walls that were at the old height follow, and the
 * levels above move up or down with it.
 */
export function setLevelWallHeight(project: Project, id: Id, height: number): void {
  const level = project.levels[id]
  if (!level) throw new Error(`Level ${id} not found`)
  const old = level.wallHeight
  for (const wall of Object.values(level.walls)) {
    if (wall.kind === 'full' && Math.abs(wall.height - old) < 0.5) wall.height = height
    clampOpenings(level, wall.id)
  }
  level.wallHeight = height
  restackLevels(project)
}
