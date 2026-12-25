import { getFurniture } from '../furniture/catalog'
import { normalizeAngle } from '../furniture/placement'
import { ridersOf } from '../furniture/stacking'
import { createId } from '../model/factory'
import type { FurnitureItem, Id, Level, Vec2 } from '../model/types'

/** Default height of an item's base: on the floor, on the wall at its catalog height, or
 * hanging so its top touches the ceiling. */
export function defaultElevation(catalogId: string, wallHeight: number): number {
  const def = getFurniture(catalogId)
  if (!def) return 0
  if (def.placement === 'wall') return def.elevation ?? 120
  if (def.placement === 'ceiling') return Math.max(0, wallHeight - def.size[2])
  return 0
}

export function addFurniture(
  level: Level,
  catalogId: string,
  position: Vec2,
  rotation = 0,
  elevation = defaultElevation(catalogId, level.wallHeight),
): Id {
  const id = createId('furniture')
  level.furniture[id] = {
    id,
    catalogId,
    position: { ...position },
    elevation,
    rotation: normalizeAngle(rotation),
  }
  return id
}

export type FurniturePatch = Partial<Omit<FurnitureItem, 'id'>>

export function updateFurniture(level: Level, id: Id, patch: FurniturePatch): void {
  const item = level.furniture[id]
  if (!item) throw new Error(`Furniture ${id} not found`)
  Object.assign(item, patch)
  item.rotation = normalizeAngle(item.rotation)
  item.elevation = Math.max(0, item.elevation)
}

/**
 * Copies items, shifted by `offset`, together with the things standing on them. Returns the
 * new ids of `ids` in the same order, then those of the copied riders.
 */
export function duplicateFurniture(level: Level, ids: readonly Id[], offset: Vec2): Id[] {
  const created: Id[] = []
  const all = [...ids]
  for (const id of ids) for (const r of ridersOf(level, id)) if (!all.includes(r)) all.push(r)
  for (const id of all) {
    const item = level.furniture[id]
    if (!item) continue
    const copy = structuredCloneItem(item)
    copy.id = createId('furniture')
    copy.position = { x: item.position.x + offset.x, y: item.position.y + offset.y }
    level.furniture[copy.id] = copy
    created.push(copy.id)
  }
  return created
}

const structuredCloneItem = (item: FurnitureItem): FurnitureItem => ({
  ...item,
  position: { ...item.position },
})

/** Whether an item is a lamp. */
export const isLamp = (item: FurnitureItem) => getFurniture(item.catalogId)?.light !== undefined

/** Switches every lamp on these levels on or off. Returns how many lamps there are. */
export function switchLamps(levels: Iterable<Level>, on: boolean): number {
  let count = 0
  for (const level of levels) {
    for (const item of Object.values(level.furniture)) {
      if (!isLamp(item)) continue
      count++
      if (on) delete item.lightOn
      else item.lightOn = false
    }
  }
  return count
}
