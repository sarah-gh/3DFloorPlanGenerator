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

export const FINISHES = {
  exteriorWall: { materialId: 'plaster', color: '#e8e2d6' },
  interiorWall: { materialId: 'paint', color: '#f4f2ee' },
  floor: { materialId: 'wood-oak', color: '#c8a27a' },
  ceiling: { materialId: 'paint', color: '#ffffff' },
  roof: { materialId: 'roof-tiles', color: '#8a4b3a' },
} as const satisfies Record<string, SurfaceFinish>
