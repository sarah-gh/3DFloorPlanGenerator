import { add } from '../geometry/vec2'
import { signedArea } from '../geometry/polygon'
import { createId } from '../model/factory'
import type { GroundArea, Id, Level, SurfaceFinish, Vec2 } from '../model/types'

/** Ready-made outdoor surfaces offered by the Outdoor tool. Material ids are from the catalog. */
export const AREA_PRESETS: readonly { id: string; name: string; finish: SurfaceFinish }[] = [
  { id: 'lawn', name: 'Lawn', finish: { materialId: 'grass', color: '#7ea657' } },
  { id: 'patio', name: 'Patio', finish: { materialId: 'paving', color: '#ffffff' } },
  { id: 'path', name: 'Path', finish: { materialId: 'cobblestone', color: '#ffffff' } },
  { id: 'pavers', name: 'Driveway', finish: { materialId: 'pavers', color: '#ffffff' } },
  { id: 'gravel', name: 'Gravel', finish: { materialId: 'gravel', color: '#ffffff' } },
  { id: 'deck', name: 'Deck', finish: { materialId: 'wood-planks', color: '#ffffff' } },
  { id: 'bed', name: 'Flower bed', finish: { materialId: 'soil', color: '#ffffff' } },
  { id: 'mulch', name: 'Mulch bed', finish: { materialId: 'mulch', color: '#ffffff' } },
]

/** Adds an outdoor area. Points are stored clockwise on screen. Returns null if degenerate. */
export function addArea(
  level: Level,
  points: Vec2[],
  finish: SurfaceFinish,
  name: string,
): Id | null {
  if (points.length < 3 || Math.abs(signedArea(points)) < 100) return null
  const ordered = signedArea(points) < 0 ? [...points].reverse() : [...points]
  const id = createId('area')
  level.areas[id] = { id, name, points: ordered.map((p) => ({ ...p })), finish: { ...finish } }
  return id
}

export type AreaPatch = Partial<Omit<GroundArea, 'id'>>

export function updateArea(level: Level, id: Id, patch: AreaPatch): void {
  const area = level.areas[id]
  if (!area) throw new Error(`Area ${id} not found`)
  Object.assign(area, patch)
}

/** Moves an area so its points are `start` shifted by `delta`. */
export function moveArea(level: Level, id: Id, start: readonly Vec2[], delta: Vec2): void {
  const area = level.areas[id]
  if (!area) throw new Error(`Area ${id} not found`)
  area.points = start.map((p) => add(p, delta))
}
