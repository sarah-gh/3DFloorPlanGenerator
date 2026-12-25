/**
 * Edits to the wall graph of one level.
 *
 * These functions mutate the level they are given. Call them inside a History recipe
 * (on an Immer draft) so every change can be undone.
 */
import { DEFAULTS } from '../model/defaults'
import { createId } from '../model/factory'
import { findNodeNear, getWallLength, getWallSegment, getWallsAtNode } from '../model/queries'
import type { Id, Level, SurfaceFinish, Vec2, Wall, WallKind } from '../model/types'
import { projectOnSegment, segmentIntersection } from '../geometry/segment'
import { distance, dot, sub } from '../geometry/vec2'

/** Points closer than this (cm) are treated as the same point. */
export const JOIN_TOLERANCE = 1

export interface NewWallOptions {
  thickness?: number
  height?: number
  kind?: WallKind
  left?: SurfaceFinish | null
  right?: SurfaceFinish | null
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

const findWallBetween = (level: Level, a: Id, b: Id): Wall | undefined =>
  Object.values(level.walls).find(
    (w) => (w.startNodeId === a && w.endNodeId === b) || (w.startNodeId === b && w.endNodeId === a),
  )

/**
 * Adds a wall from `start` to `end`.
 *
 * The wall joins the graph: its endpoints snap to existing nodes or split walls they land on,
 * and where it crosses existing walls or passes over existing nodes, both are split there.
 * So one call may create several wall segments. Returns the ids of the new segments, in order
 * from start to end. Segments that already exist are skipped.
 */
export function addWall(level: Level, start: Vec2, end: Vec2, options: NewWallOptions = {}): Id[] {
  const tolerance = options.tolerance ?? JOIN_TOLERANCE
  const totalLength = distance(start, end)
  if (totalLength <= tolerance) return []

  // Points along the new wall where it must connect to the existing graph.
  const dir = sub(end, start)
  const along = (p: Vec2) => dot(sub(p, start), dir) / (totalLength * totalLength)
  const stops: Vec2[] = [start, end]

  for (const wall of Object.values(level.walls)) {
    const seg = getWallSegment(level, wall)
    const hit = segmentIntersection(start, end, seg.start, seg.end)
    if (hit) stops.push(hit)
  }
  for (const node of Object.values(level.nodes)) {
    const hit = projectOnSegment(node.position, start, end)
    if (hit.distance <= tolerance) stops.push(node.position)
  }

  stops.sort((a, b) => along(a) - along(b))
  const unique: Vec2[] = []
  for (const p of stops) {
    if (unique.length === 0 || distance(unique.at(-1)!, p) > tolerance) unique.push({ ...p })
  }

  const nodeIds = unique.map((p) => resolveNodeAt(level, p, tolerance))
  const created: Id[] = []
  for (let i = 0; i < nodeIds.length - 1; i++) {
    const a = nodeIds[i]!
    const b = nodeIds[i + 1]!
    if (a === b || findWallBetween(level, a, b)) continue
    const id = createId('wall')
    level.walls[id] = {
      id,
      startNodeId: a,
      endNodeId: b,
      kind: options.kind ?? 'full',
      thickness: options.thickness ?? DEFAULTS.exteriorWallThickness,
      height: options.height ?? level.wallHeight,
      left: options.left ? { ...options.left } : null,
      right: options.right ? { ...options.right } : null,
    }
    created.push(id)
  }
  return created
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
  level.walls[secondId] = {
    ...wall,
    id: secondId,
    startNodeId: middleNodeId,
    left: wall.left ? { ...wall.left } : null,
    right: wall.right ? { ...wall.right } : null,
  }
  wall.endNodeId = middleNodeId

  for (const opening of Object.values(level.openings)) {
    if (opening.wallId === wallId && opening.offset > splitAt) {
      opening.wallId = secondId
      opening.offset -= splitAt
    }
  }
  clampOpenings(level, wallId)
  clampOpenings(level, secondId)
  return middleNodeId
}

/** Moves a node; every wall attached to it follows. */
export function moveNode(level: Level, nodeId: Id, position: Vec2): void {
  const node = level.nodes[nodeId]
  if (!node) throw new Error(`Node ${nodeId} not found`)
  node.position = { ...position }
  for (const wall of getWallsAtNode(level, nodeId)) clampOpenings(level, wall.id)
}

/**
 * Merges node `fromId` into node `intoId`: walls attached to `fromId` are re-attached to
 * `intoId`. Walls that would become zero-length or duplicate are removed.
 */
export function mergeNodes(level: Level, fromId: Id, intoId: Id): void {
  if (fromId === intoId) return
  for (const wall of getWallsAtNode(level, fromId)) {
    const otherId = wall.startNodeId === fromId ? wall.endNodeId : wall.startNodeId
    if (otherId === intoId || findWallBetween(level, otherId, intoId)) {
      removeWall(level, wall.id)
      continue
    }
    if (wall.startNodeId === fromId) wall.startNodeId = intoId
    else wall.endNodeId = intoId
    clampOpenings(level, wall.id)
  }
  delete level.nodes[fromId]
}

/** Removes a wall, its openings, and any node no longer used by a wall. */
export function removeWall(level: Level, wallId: Id): void {
  const wall = requireWall(level, wallId)
  delete level.walls[wallId]
  for (const opening of Object.values(level.openings)) {
    if (opening.wallId === wallId) delete level.openings[opening.id]
  }
  for (const nodeId of [wall.startNodeId, wall.endNodeId]) {
    if (level.nodes[nodeId] && getWallsAtNode(level, nodeId).length === 0) {
      delete level.nodes[nodeId]
    }
  }
}

export type WallPatch = Partial<Pick<Wall, 'kind' | 'thickness' | 'height' | 'left' | 'right'>>

export function updateWall(level: Level, wallId: Id, patch: WallPatch): void {
  Object.assign(requireWall(level, wallId), patch)
  clampOpenings(level, wallId)
}

/**
 * Changes a wall's length by moving its end node along the wall's direction.
 * Walls attached to the end node follow.
 */
export function setWallLength(level: Level, wallId: Id, newLength: number): void {
  const wall = requireWall(level, wallId)
  const { start, end } = getWallSegment(level, wall)
  const current = distance(start, end)
  if (current === 0 || newLength <= 0) return
  const k = newLength / current
  moveNode(level, wall.endNodeId, {
    x: start.x + (end.x - start.x) * k,
    y: start.y + (end.y - start.y) * k,
  })
}

/** Keeps every opening of a wall inside the wall after its length changed. */
/** Keeps a wall's openings on it: along its length and below its top. */
export function clampOpenings(level: Level, wallId: Id): void {
  const wall = level.walls[wallId]
  if (!wall) return
  const wallLength = getWallLength(level, wall)
  for (const opening of Object.values(level.openings)) {
    if (opening.wallId !== wallId) continue
    const half = Math.min(opening.width, wallLength) / 2
    opening.offset = Math.min(Math.max(opening.offset, half), wallLength - half)
    // Keep the top inside a full wall: lower the sill first, then cut the height.
    if (wall.kind !== 'full') continue
    opening.height = Math.min(opening.height, wall.height)
    opening.sillHeight = Math.max(0, Math.min(opening.sillHeight, wall.height - opening.height))
  }
}

function requireWall(level: Level, wallId: Id): Wall {
  const wall = level.walls[wallId]
  if (!wall) throw new Error(`Wall ${wallId} not found`)
  return wall
}
