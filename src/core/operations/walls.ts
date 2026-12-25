/**
 * Edits to the wall graph of one level.
 *
 * These functions mutate the level they are given. Call them inside a History recipe
 * (on an Immer draft) so every change can be undone.
 */
import { DEFAULTS } from '../model/defaults'
import { copyFinish, createId } from '../model/factory'
import { findNodeNear, getWallLength, getWallSegment, getWallsAtNode } from '../model/queries'
import type { Id, Level, SurfaceFinish, Vec2, Wall, WallKind } from '../model/types'
import { projectOnSegment } from '../geometry/segment'
import { distance } from '../geometry/vec2'

/** Points closer than this (cm) are treated as the same point. */
export const JOIN_TOLERANCE = 1

export interface NewWallOptions {
  thickness?: number
  height?: number
  kind?: WallKind
  left: SurfaceFinish
  right: SurfaceFinish
  tolerance?: number
}

export function addNode(level: Level, position: Vec2): Id {
  const id = createId('node')
  level.nodes[id] = { id, position: { ...position } }
  return id
}

/**
 * Returns the node at `position`: an existing node, a new node that splits a wall
 * passing through the point, or a new free node.
 */
export function resolveNodeAt(level: Level, position: Vec2, tolerance = JOIN_TOLERANCE): Id {
  const existing = findNodeNear(level, position, tolerance)
  if (existing) return existing

  for (const wall of Object.values(level.walls)) {
    const { start, end } = getWallSegment(level, wall)
    const hit = projectOnSegment(position, start, end)
    if (hit.distance <= tolerance && hit.t > 0 && hit.t < 1) {
      return splitWall(level, wall.id, hit.point)
    }
  }
  return addNode(level, position)
}

/**
 * Adds a wall from `start` to `end`. Endpoints join existing nodes, or split existing walls
 * they land on, so that connected walls share nodes. Returns null for zero-length walls
 * or when an identical wall already exists.
 */
export function addWall(level: Level, start: Vec2, end: Vec2, options: NewWallOptions): Id | null {
  const tolerance = options.tolerance ?? JOIN_TOLERANCE
  if (distance(start, end) <= tolerance) return null

  const startNodeId = resolveNodeAt(level, start, tolerance)
  const endNodeId = resolveNodeAt(level, end, tolerance)
  if (startNodeId === endNodeId) return null

  const duplicate = Object.values(level.walls).some(
    (w) =>
      (w.startNodeId === startNodeId && w.endNodeId === endNodeId) ||
      (w.startNodeId === endNodeId && w.endNodeId === startNodeId),
  )
  if (duplicate) return null

  const id = createId('wall')
  level.walls[id] = {
    id,
    startNodeId,
    endNodeId,
    kind: options.kind ?? 'full',
    thickness: options.thickness ?? DEFAULTS.exteriorWallThickness,
    height: options.height ?? level.wallHeight,
    left: copyFinish(options.left),
    right: copyFinish(options.right),
  }
  return id
}

/**
 * Splits a wall at `point` (projected onto the wall). The original wall keeps the first part;
 * a new wall with the same properties gets the second part. Openings follow the part that
 * holds their center. Returns the id of the new middle node.
 */
export function splitWall(level: Level, wallId: Id, point: Vec2): Id {
  const wall = requireWall(level, wallId)
  const { start, end } = getWallSegment(level, wall)
  const hit = projectOnSegment(point, start, end)
  const splitAt = distance(start, hit.point)

  const middleNodeId = addNode(level, hit.point)
  const secondId = createId('wall')
  const second: Wall = {
    ...wall,
    id: secondId,
    startNodeId: middleNodeId,
    left: copyFinish(wall.left),
    right: copyFinish(wall.right),
  }
  level.walls[secondId] = second
  wall.endNodeId = middleNodeId

  for (const opening of Object.values(level.openings)) {
    if (opening.wallId === wallId && opening.offset > splitAt) {
      opening.wallId = secondId
      opening.offset -= splitAt
    }
  }
  return middleNodeId
}

/** Moves a node; every wall attached to it follows. */
export function moveNode(level: Level, nodeId: Id, position: Vec2): void {
  const node = level.nodes[nodeId]
  if (!node) throw new Error(`Node ${nodeId} not found`)
  node.position = { ...position }
  for (const wall of getWallsAtNode(level, nodeId)) clampOpenings(level, wall.id)
}

/** Removes a wall, its openings, and any node no longer used by a wall. */
export function removeWall(level: Level, wallId: Id): void {
  const wall = requireWall(level, wallId)
  delete level.walls[wallId]
  for (const opening of Object.values(level.openings)) {
    if (opening.wallId === wallId) delete level.openings[opening.id]
  }
  for (const nodeId of [wall.startNodeId, wall.endNodeId]) {
    if (getWallsAtNode(level, nodeId).length === 0) delete level.nodes[nodeId]
  }
}

export type WallPatch = Partial<Pick<Wall, 'kind' | 'thickness' | 'height' | 'left' | 'right'>>

export function updateWall(level: Level, wallId: Id, patch: WallPatch): void {
  Object.assign(requireWall(level, wallId), patch)
}

/** Keeps every opening of a wall inside the wall after its length changed. */
export function clampOpenings(level: Level, wallId: Id): void {
  const wall = requireWall(level, wallId)
  const wallLength = getWallLength(level, wall)
  for (const opening of Object.values(level.openings)) {
    if (opening.wallId !== wallId) continue
    const half = Math.min(opening.width, wallLength) / 2
    opening.offset = Math.min(Math.max(opening.offset, half), wallLength - half)
  }
}

function requireWall(level: Level, wallId: Id): Wall {
  const wall = level.walls[wallId]
  if (!wall) throw new Error(`Wall ${wallId} not found`)
  return wall
}
