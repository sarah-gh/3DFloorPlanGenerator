import type { SurfaceFinish } from './types'

/** Default sizes, in centimeters. */
export const DEFAULTS = {
  wallHeight: 270,
  exteriorWallThickness: 20,
  interiorWallThickness: 12,
  door: { width: 90, height: 210 },
  window: { width: 120, height: 120, sillHeight: 90 },
  arch: { width: 100, height: 220 },
  roof: { pitch: 30, overhang: 40, thickness: 20 },
} as const

/** Starting finishes. Material ids are from core/materials/catalog.ts; '#ffffff' on a
 * natural material (wood, tile, roofing) means "as it is". */
export const FINISHES = {
  exteriorWall: { materialId: 'stucco', color: '#e8e2d6' },
  interiorWall: { materialId: 'paint', color: '#f4f2ee' },
  floor: { materialId: 'wood-laminate', color: '#ffffff' },
  ceiling: { materialId: 'paint', color: '#ffffff' },
  roof: { materialId: 'roof-clay', color: '#ffffff' },
  fence: { materialId: 'wood-boards', color: '#ffffff' },
  ground: { materialId: 'grass', color: '#7ea657' },
} as const satisfies Record<string, SurfaceFinish>
