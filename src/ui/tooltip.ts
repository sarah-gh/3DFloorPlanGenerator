/**
 * One shared tooltip, shown right away when the pointer rests on a control (native `title`
 * tooltips take a second and a half). Controls call `showTooltip` on hover and focus.
 */
import { reactive } from 'vue'

export type TooltipSide = 'top' | 'right' | 'bottom' | 'left'

export interface TooltipContent {
  label: string
  shortcut?: string
  /** A short line on what the control does. */
  detail?: string
  side?: TooltipSide
}

export const tooltip = reactive<{
  content: TooltipContent | null
  rect: { top: number; left: number; right: number; bottom: number } | null
}>({ content: null, rect: null })

let timer = 0

/** Touch screens have no hover: a tap would leave a tooltip standing over the screen. */
const noHover = typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches

export function showTooltip(el: Element, content: TooltipContent) {
  if (noHover) return
  window.clearTimeout(timer)
  const r = el.getBoundingClientRect()
  // A short delay keeps tooltips from flashing while the pointer crosses a toolbar.
  timer = window.setTimeout(
    () => {
      tooltip.rect = { top: r.top, left: r.left, right: r.right, bottom: r.bottom }
      tooltip.content = content
    },
    tooltip.content ? 0 : 120,
  )
}

export function hideTooltip() {
  window.clearTimeout(timer)
  tooltip.content = null
}
