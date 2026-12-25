/**
 * Rugs are drawn by the app instead of loaded from a model, so each one can take any size,
 * pattern and colors. The catalog offers a few starting points; a placed rug keeps its own
 * changes on the item (`size`, `pattern`, `color`, `accent`, `round`).
 */
import type { FurnitureItem, RugPattern } from '../model/types'

export interface RugStyle {
  pattern: RugPattern
  color: string
  accent: string
  round: boolean
}

export interface RugPreset extends RugStyle {
  id: string
  name: string
  /** Width, depth (cm). */
  size: [number, number]
}

/** Rugs lie flat: this is their height (cm). */
export const RUG_THICKNESS = 1.2

export const RUG_PATTERNS: readonly { id: RugPattern; name: string }[] = [
  { id: 'plain', name: 'Plain' },
  { id: 'border', name: 'Border' },
  { id: 'stripes', name: 'Stripes' },
  { id: 'checks', name: 'Checks' },
  { id: 'kilim', name: 'Kilim' },
  { id: 'medallion', name: 'Medallion' },
]

export const RUG_PRESETS: readonly RugPreset[] = [
  {
    id: 'rug-persian',
    name: 'Persian rug',
    size: [200, 300],
    pattern: 'medallion',
    color: '#8c2f2b',
    accent: '#e3c48f',
    round: false,
  },
  {
    id: 'rug-kilim',
    name: 'Kilim rug',
    size: [160, 230],
    pattern: 'kilim',
    color: '#b5553a',
    accent: '#2f3d55',
    round: false,
  },
  {
    id: 'rug-bordered',
    name: 'Bordered rug',
    size: [200, 290],
    pattern: 'border',
    color: '#d9d1c3',
    accent: '#5b6b7a',
    round: false,
  },
  {
    id: 'rug-striped',
    name: 'Striped rug',
    size: [170, 240],
    pattern: 'stripes',
    color: '#e8e2d6',
    accent: '#3d5a6c',
    round: false,
  },
  {
    id: 'rug-checked',
    name: 'Checked rug',
    size: [160, 160],
    pattern: 'checks',
    color: '#ece7dc',
    accent: '#6f7f5a',
    round: false,
  },
  {
    id: 'rug-plain',
    name: 'Plain rug',
    size: [140, 200],
    pattern: 'plain',
    color: '#9a8b78',
    accent: '#6e6254',
    round: false,
  },
  {
    id: 'rug-round',
    name: 'Round rug',
    size: [160, 160],
    pattern: 'border',
    color: '#c9b79c',
    accent: '#7a5a3c',
    round: true,
  },
  {
    id: 'rug-runner',
    name: 'Hall runner',
    size: [80, 300],
    pattern: 'kilim',
    color: '#7d2f33',
    accent: '#d8c39a',
    round: false,
  },
]

const presets = new Map(RUG_PRESETS.map((r) => [r.id, r]))

export const getRugPreset = (catalogId: string): RugPreset | undefined => presets.get(catalogId)
export const isRug = (catalogId: string): boolean => presets.has(catalogId)

/** How a rug looks: its preset, with the item's own changes on top. */
export function rugStyle(
  item: Pick<FurnitureItem, 'catalogId' | 'pattern' | 'color' | 'accent' | 'round'>,
): RugStyle | null {
  const preset = presets.get(item.catalogId)
  if (!preset) return null
  return {
    pattern: item.pattern ?? preset.pattern,
    color: item.color ?? preset.color,
    accent: item.accent ?? preset.accent,
    round: item.round ?? preset.round,
  }
}

/** A key that changes whenever the rug's picture would. */
export const rugKey = (style: RugStyle, width: number, depth: number) =>
  `${style.pattern}|${style.color}|${style.accent}|${style.round}|${Math.round(width)}|${Math.round(depth)}`

/** Smallest and largest side of a rug (cm). */
export const RUG_LIMITS = { min: 40, max: 800 } as const
