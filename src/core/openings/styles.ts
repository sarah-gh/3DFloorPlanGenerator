/**
 * Styles of doors, windows and arches. An opening's `catalogId` is one of these ids; it
 * picks the 3D model and the plan symbol. Unknown ids fall back to the kind's first style.
 */
import { DEFAULTS } from '../model/defaults'
import type { OpeningKind } from '../model/types'
import type { OpeningShape } from './shape'

export interface OpeningStyle {
  id: string
  kind: OpeningKind
  name: string
  /** Outline of the hole in the wall. */
  shape: OpeningShape
  /** Narrowest width (cm) the style makes sense at. */
  minWidth: number
  /** Width (cm) to switch to when the opening is narrower than `minWidth`. */
  defaultWidth: number
  /** Height and sill (cm) the style starts with; others keep the opening's own. */
  defaultHeight?: number
  defaultSill?: number
}

const style = (s: Omit<OpeningStyle, 'shape'> & { shape?: OpeningShape }): OpeningStyle => ({
  shape: 'rect',
  ...s,
})

export const OPENING_STYLES: readonly OpeningStyle[] = [
  style({ id: 'door-single', kind: 'door', name: 'Panel door', minWidth: 50, defaultWidth: 90 }),
  style({ id: 'door-flush', kind: 'door', name: 'Flush door', minWidth: 50, defaultWidth: 90 }),
  style({ id: 'door-glazed', kind: 'door', name: 'Glazed door', minWidth: 60, defaultWidth: 90 }),
  style({
    id: 'door-arched',
    kind: 'door',
    name: 'Arched door',
    shape: 'arched',
    minWidth: 70,
    defaultWidth: 100,
    defaultHeight: 240,
  }),
  style({
    id: 'door-transom',
    kind: 'door',
    name: 'Door with transom',
    minWidth: 60,
    defaultWidth: 90,
    defaultHeight: 250,
  }),
  style({
    id: 'door-sidelights',
    kind: 'door',
    name: 'Door with side lights',
    minWidth: 130,
    defaultWidth: 160,
  }),
  style({
    id: 'door-double',
    kind: 'door',
    name: 'French doors',
    minWidth: 100,
    defaultWidth: 140,
  }),
  style({
    id: 'door-sliding',
    kind: 'door',
    name: 'Sliding glass door',
    minWidth: 120,
    defaultWidth: 180,
  }),
  style({ id: 'door-barn', kind: 'door', name: 'Barn door', minWidth: 70, defaultWidth: 100 }),
  style({
    id: 'window-standard',
    kind: 'window',
    name: 'Casement',
    minWidth: 40,
    defaultWidth: 120,
  }),
  style({
    id: 'window-fixed',
    kind: 'window',
    name: 'Single pane',
    minWidth: 30,
    defaultWidth: 100,
  }),
  style({ id: 'window-grid', kind: 'window', name: 'Grid panes', minWidth: 50, defaultWidth: 120 }),
  style({ id: 'window-sliding', kind: 'window', name: 'Sliding', minWidth: 80, defaultWidth: 150 }),
  style({
    id: 'window-transom',
    kind: 'window',
    name: 'With top light',
    minWidth: 50,
    defaultWidth: 120,
    defaultHeight: 160,
  }),
  style({
    id: 'window-arched',
    kind: 'window',
    name: 'Arched top',
    shape: 'arched',
    minWidth: 40,
    defaultWidth: 100,
    defaultHeight: 160,
  }),
  style({
    id: 'window-round',
    kind: 'window',
    name: 'Round',
    shape: 'round',
    minWidth: 30,
    defaultWidth: 70,
    defaultHeight: 70,
    defaultSill: 130,
  }),
  style({
    id: 'window-full',
    kind: 'window',
    name: 'Floor to ceiling',
    minWidth: 60,
    defaultWidth: 200,
    defaultHeight: 240,
    defaultSill: 0,
  }),
  style({
    id: 'arch-standard',
    kind: 'arch',
    name: 'Open passage',
    minWidth: 40,
    defaultWidth: 100,
  }),
  style({
    id: 'arch-round',
    kind: 'arch',
    name: 'Round arch',
    shape: 'arched',
    minWidth: 60,
    defaultWidth: 120,
    defaultHeight: 230,
  }),
]

export const stylesFor = (kind: OpeningKind): OpeningStyle[] =>
  OPENING_STYLES.filter((s) => s.kind === kind)

export function getOpeningStyle(id: string, kind: OpeningKind): OpeningStyle {
  const found = OPENING_STYLES.find((s) => s.id === id && s.kind === kind)
  return found ?? stylesFor(kind)[0]!
}

export const DEFAULT_STYLE: Record<OpeningKind, string> = {
  door: 'door-single',
  window: 'window-standard',
  arch: 'arch-standard',
}

/**
 * The size an opening takes when it switches from `previous` to `style`: wider if the style
 * needs it (up to `room`, the wall's length), and the style's own height and sill if it has
 * them. A height or sill that only came from the previous style (a floor-to-ceiling
 * window's zero sill, a round window's small height) goes back to the kind's default, so
 * it does not carry over into a style it does not suit.
 */
export function sizeForStyle(
  style: OpeningStyle,
  current: { width: number; height: number; sillHeight: number },
  room = Infinity,
  previous?: OpeningStyle,
): { width: number; height: number; sillHeight: number } {
  const plain = DEFAULTS[style.kind]
  const fromPrevious = (own: number | undefined, prev: number | undefined, fallback: number) =>
    own ?? (prev !== undefined && previous !== style ? fallback : undefined)
  const sillDefault = 'sillHeight' in plain ? plain.sillHeight : 0
  return {
    width: current.width < style.minWidth ? Math.min(style.defaultWidth, room) : current.width,
    height:
      fromPrevious(style.defaultHeight, previous?.defaultHeight, plain.height) ?? current.height,
    sillHeight:
      fromPrevious(style.defaultSill, previous?.defaultSill, sillDefault) ?? current.sillHeight,
  }
}

/** Colors a door or window has until the user picks others. */
export const DEFAULT_FRAME_COLOR = '#f4f2ee'
export const DEFAULT_LEAF_COLOR = '#9c7350'

/** Quick picks for frames and door leaves. */
export const OPENING_COLOR_PRESETS = [
  { name: 'White', color: '#f4f2ee' },
  { name: 'Anthracite', color: '#3b3f44' },
  { name: 'Black', color: '#1d1e20' },
  { name: 'Oak', color: '#b08455' },
  { name: 'Walnut', color: '#6b4a32' },
  { name: 'Sage', color: '#8a9a7b' },
  { name: 'Navy', color: '#2e4057' },
  { name: 'Red', color: '#9b3b31' },
]

/** Whether a style has a solid leaf that can take a color (not all-glass sliding doors). */
export const hasColoredLeaf = (style: OpeningStyle) =>
  style.kind === 'door' && style.id !== 'door-sliding' && style.id !== 'door-glazed'
