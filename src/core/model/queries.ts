import { distance } from '../geometry/vec2'
import type { Id, Level, Project, Vec2, Wall } from './types'

export function getLevel(project: Project, levelId: Id): Level {
  const level = project.levels[levelId]
  if (!level) throw new Error(`Level ${levelId} not found`)
  return level
}

export interface WallSegment {
  start: Vec2
  end: Vec2
}

export function getWallSegment(level: Level, wall: Wall): WallSegment {
  const start = level.nodes[wall.startNodeId]
  const end = level.nodes[wall.endNodeId]
  if (!start || !end) throw new Error(`Wall ${wall.id} references a missing node`)
  return { start: start.position, end: end.position }
}

export function getWallLength(level: Level, wall: Wall): number {
  const { start, end } = getWallSegment(level, wall)
  return distance(start, end)
}

/** Walls that start or end at the node. */
export function getWallsAtNode(level: Level, nodeId: Id): Wall[] {
  return Object.values(level.walls).filter(
    (w) => w.startNodeId === nodeId || w.endNodeId === nodeId,
  )
}

export function findNodeNear(level: Level, point: Vec2, tolerance: number): Id | null {
  let best: Id | null = null
  let bestDist = tolerance
  for (const node of Object.values(level.nodes)) {
    const d = distance(node.position, point)
    if (d <= bestDist) {
      best = node.id
      bestDist = d
    }
  }
  return best
}
