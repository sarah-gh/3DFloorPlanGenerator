/**
 * Room detection: rooms are the enclosed faces of the wall graph.
 *
 * The walls form a planar graph (walls are split wherever they meet, see operations/walls).
 * Walking each face of that graph keeping the face on the same side gives every enclosed
 * area as a closed polygon. Walls that do not enclose anything (dead ends) are ignored.
 */
import { area, centroid, containsPoint, signedArea } from '../geometry/polygon'
import type { Id, Level, Room, Vec2 } from '../model/types'

export interface DetectedFace {
  /** Node ids around the face, in order. */
  nodeIds: Id[]
  /** Wall ids around the face; wallIds[i] joins nodeIds[i] and nodeIds[i + 1]. */
  wallIds: Id[]
  polygon: Vec2[]
  /** Area in cm². */
  area: number
}

interface HalfEdge {
  from: Id
  to: Id
  wallId: Id
  angle: number
}

/**
 * The walls that can enclose something: fences never do, and neither do chains ending in a
 * node with one wall (removing them cannot change any face).
 */
function prunedWallIds(level: Level): Set<Id> {
  const degree = new Map<Id, number>()
  const enclosing = Object.values(level.walls).filter((w) => w.kind !== 'fence')
  const alive = new Set(enclosing.map((w) => w.id))
  for (const w of enclosing) {
    degree.set(w.startNodeId, (degree.get(w.startNodeId) ?? 0) + 1)
    degree.set(w.endNodeId, (degree.get(w.endNodeId) ?? 0) + 1)
  }
  let changed = true
  while (changed) {
    changed = false
    for (const id of alive) {
      const w = level.walls[id]!
      if ((degree.get(w.startNodeId) ?? 0) <= 1 || (degree.get(w.endNodeId) ?? 0) <= 1) {
        alive.delete(id)
        degree.set(w.startNodeId, degree.get(w.startNodeId)! - 1)
        degree.set(w.endNodeId, degree.get(w.endNodeId)! - 1)
        changed = true
      }
    }
  }
  return alive
}

/** Finds every enclosed face of the level's wall graph. */
export function detectFaces(level: Level): DetectedFace[] {
  return traceFaces(level).inner
}

/**
 * The outer boundary of each building (each connected group of enclosing walls), as a
 * polygon running clockwise on screen like room faces do. Used for roofs.
 */
export function detectOutlines(level: Level): Vec2[][] {
  return traceFaces(level).outer.map((f) => [...f.polygon].reverse())
}

function traceFaces(level: Level): { inner: DetectedFace[]; outer: DetectedFace[] } {
  const wallIds = prunedWallIds(level)
  const outgoing = new Map<Id, HalfEdge[]>()
  const pos = (id: Id) => level.nodes[id]!.position

  for (const id of wallIds) {
    const w = level.walls[id]!
    for (const [from, to] of [
      [w.startNodeId, w.endNodeId],
      [w.endNodeId, w.startNodeId],
    ] as const) {
      const a = pos(from)
      const b = pos(to)
      const edge = { from, to, wallId: id, angle: Math.atan2(b.y - a.y, b.x - a.x) }
      const list = outgoing.get(from) ?? []
      list.push(edge)
      outgoing.set(from, list)
    }
  }
  for (const list of outgoing.values()) list.sort((a, b) => a.angle - b.angle)

  const key = (e: HalfEdge) => `${e.from}>${e.to}>${e.wallId}`
  const visited = new Set<string>()
  const faces: DetectedFace[] = []
  const outer: DetectedFace[] = []

  for (const list of outgoing.values()) {
    for (const first of list) {
      if (visited.has(key(first))) continue
      const nodeIds: Id[] = []
      const faceWalls: Id[] = []
      let edge = first
      // Each step turns to the next edge clockwise from the reverse of the current one,
      // which keeps the face on the same side and traces it as a closed loop.
      for (let guard = 0; guard < 10000; guard++) {
        visited.add(key(edge))
        nodeIds.push(edge.from)
        faceWalls.push(edge.wallId)
        const around = outgoing.get(edge.to)!
        const back = around.findIndex((e) => e.to === edge.from && e.wallId === edge.wallId)
        const next = around[(back - 1 + around.length) % around.length]!
        edge = next
        if (key(edge) === key(first)) break
      }
      const polygon = nodeIds.map((id) => ({ ...pos(id) }))
      // Interior faces run one way round; the outside of each building runs the other.
      const signed = signedArea(polygon)
      const face = { nodeIds, wallIds: faceWalls, polygon, area: area(polygon) }
      if (signed > 1e-6) faces.push(face)
      else if (signed < -1e-6) outer.push(face)
    }
  }
  return { inner: faces, outer }
}

/** A point guaranteed to lie inside the polygon, used to label it and to anchor its Room. */
export function interiorPoint(polygon: Vec2[]): Vec2 {
  const c = centroid(polygon)
  if (containsPoint(polygon, c)) return c
  // Concave polygon whose centroid is outside: take the middle of the widest horizontal
  // span through the polygon at the centroid's height (or at a few heights around it).
  const ys = polygon.map((p) => p.y)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  let best: { point: Vec2; width: number } | null = null
  for (let i = 1; i < 16; i++) {
    const y = minY + ((maxY - minY) * i) / 16
    const xs: number[] = []
    for (let j = 0; j < polygon.length; j++) {
      const a = polygon[j]!
      const b = polygon[(j + 1) % polygon.length]!
      if (a.y > y !== b.y > y) xs.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y))
    }
    xs.sort((p, q) => p - q)
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const width = xs[k + 1]! - xs[k]!
      if (!best || width > best.width) best = { point: { x: (xs[k]! + xs[k + 1]!) / 2, y }, width }
    }
  }
  return best?.point ?? c
}

export interface DerivedRoom {
  /** The Room record id when the user has edited this room, otherwise a key from its walls. */
  id: Id
  /**
   * A key from the room's walls. Unlike `id`, it stays the same when the user first edits
   * the room (which creates its Room record), so it is safe across a preview.
   */
  key: string
  /** The matching Room record, or null for a room the user has not edited yet. */
  room: Room | null
  face: DetectedFace
  labelPoint: Vec2
}

/** Detects the rooms of a level and matches each to its Room record by anchor point. */
export function deriveRooms(level: Level): DerivedRoom[] {
  const faces = detectFaces(level)
  const records = Object.values(level.rooms)
  const used = new Set<Id>()

  // Smallest faces first, so a record's anchor matches the innermost face that contains it.
  const ordered = [...faces].sort((a, b) => a.area - b.area)
  return ordered.map((face) => {
    const room =
      records.find((r) => !used.has(r.id) && containsPoint(face.polygon, r.anchor)) ?? null
    if (room) used.add(room.id)
    const key = `auto:${[...face.wallIds].sort().join(',')}`
    return {
      id: room?.id ?? key,
      key,
      room,
      face,
      labelPoint: interiorPoint(face.polygon),
    }
  })
}
