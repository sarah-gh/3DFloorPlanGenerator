/**
 * Styles of doors, windows and arches. An opening's `catalogId` is one of these ids; it
 * picks the 3D model and the plan symbol. Unknown ids fall back to the kind's first style.
 */
import type { OpeningKind } from '../model/types'

export interface OpeningStyle {
  id: string
  kind: OpeningKind
  name: string
  /** Narrowest width (cm) the style makes sense at. */
  minWidth: number
  /** Width (cm) to switch to when the opening is narrower than `minWidth`. */
  defaultWidth: number
}

export const OPENING_STYLES: readonly OpeningStyle[] = [
  { id: 'door-single', kind: 'door', name: 'Panel door', minWidth: 50, defaultWidth: 90 },
  { id: 'door-flush', kind: 'door', name: 'Flush door', minWidth: 50, defaultWidth: 90 },
  { id: 'door-glazed', kind: 'door', name: 'Glazed door', minWidth: 60, defaultWidth: 90 },
  { id: 'door-double', kind: 'door', name: 'French doors', minWidth: 100, defaultWidth: 140 },
  {
    id: 'door-sliding',
    kind: 'door',
    name: 'Sliding glass door',
    minWidth: 120,
    defaultWidth: 180,
  },
  { id: 'window-standard', kind: 'window', name: 'Casement', minWidth: 40, defaultWidth: 120 },
  { id: 'window-fixed', kind: 'window', name: 'Single pane', minWidth: 30, defaultWidth: 100 },
  { id: 'window-grid', kind: 'window', name: 'Grid panes', minWidth: 50, defaultWidth: 120 },
  { id: 'window-sliding', kind: 'window', name: 'Sliding', minWidth: 80, defaultWidth: 150 },
  { id: 'arch-standard', kind: 'arch', name: 'Open passage', minWidth: 40, defaultWidth: 100 },
]

export const stylesFor = (kind: OpeningKind): OpeningStyle[] =>
  OPENING_STYLES.filter((s) => s.kind === kind)

export function getOpeningStyle(id: string, kind: OpeningKind): OpeningStyle {
  const style = OPENING_STYLES.find((s) => s.id === id && s.kind === kind)
  return style ?? stylesFor(kind)[0]!
}

export const DEFAULT_STYLE: Record<OpeningKind, string> = {
  door: 'door-single',
  window: 'window-standard',
  arch: 'arch-standard',
}
