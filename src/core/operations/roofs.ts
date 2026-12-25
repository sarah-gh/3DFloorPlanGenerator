import { DEFAULTS, FINISHES } from '../model/defaults'
import { createId } from '../model/factory'
import type { Id, Level, Roof, RoofKind } from '../model/types'

export type RoofPatch = Partial<Omit<Roof, 'id'>>

/**
 * The level's automatic roof: one roof covering every building on the level, following
 * the walls (an empty outline). Returns null when the level has none.
 */
export function getAutoRoof(level: Level): Roof | null {
  return Object.values(level.roofs).find((r) => r.outline.length === 0) ?? null
}

/** Sets the kind of the level's automatic roof, creating it if needed; null removes it. */
export function setAutoRoofKind(level: Level, kind: RoofKind | null): void {
  const existing = getAutoRoof(level)
  if (kind === null) {
    if (existing) delete level.roofs[existing.id]
    return
  }
  if (existing) {
    existing.kind = kind
    return
  }
  const id: Id = createId('roof')
  level.roofs[id] = {
    id,
    kind,
    outline: [],
    pitch: DEFAULTS.roof.pitch,
    overhang: DEFAULTS.roof.overhang,
    thickness: DEFAULTS.roof.thickness,
    direction: 0,
    finish: { ...FINISHES.roof },
  }
}

export function updateRoof(level: Level, roofId: Id, patch: RoofPatch): void {
  const roof = level.roofs[roofId]
  if (!roof) throw new Error(`Roof ${roofId} not found`)
  Object.assign(roof, patch)
}
