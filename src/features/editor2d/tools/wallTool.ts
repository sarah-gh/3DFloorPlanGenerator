/** Fences are thin and low; they enclose no rooms. */
export const FENCE = { thickness: 5, height: 110 } as const

/**
 * Wall tool (and Fence tool, with `kind` 'fence'): click to start, click to place each corner, and the walls chain together.
 * Type a length and press Enter to place the next corner at that distance.
 * Double-click, Enter, right-click or Escape ends the chain. Clicking the first corner closes it.
 */
import { computed, ref } from 'vue'
import { addWall } from '@/core/operations/walls'
import { angleDeg, distance, normalize, sub, add, scale } from '@/core/geometry/vec2'
import { parseLength } from '@/core/units/length'
import type { Vec2 } from '@/core/model/types'
import type { SnapResult } from '@/core/plan/snap'
import type { ToolContext } from './context'
import { emptyOverlay, guideLines, type Overlay, type PlanTool } from './types'

const LENGTH_KEYS = /^[0-9.,'"a-z ]$/i

export function createWallTool(ctx: ToolContext, mode: 'wall' | 'fence' = 'wall'): PlanTool {
  const wallOptions = () =>
    mode === 'fence'
      ? { thickness: FENCE.thickness, kind: 'fence' as const, height: FENCE.height }
      : { thickness: ctx.editor.wallOptions.thickness, kind: ctx.editor.wallOptions.kind }
  const start = ref<Vec2 | null>(null)
  const first = ref<Vec2 | null>(null)
  const current = ref<SnapResult | null>(null)
  const typed = ref('')

  const units = () => ctx.project.project.settings.units

  /** The end point of the segment being drawn: typed length if any, else the pointer. */
  const target = computed<Vec2 | null>(() => {
    if (!current.value) return null
    if (!start.value || !typed.value) return current.value.point
    const len = parseLength(typed.value, units())
    const dir = normalize(sub(current.value.point, start.value))
    if (len === null || (dir.x === 0 && dir.y === 0)) return current.value.point
    return add(start.value, scale(dir, len))
  })

  const overlay = computed<Overlay>(() => {
    const o = emptyOverlay()
    const snap = current.value
    if (snap) {
      o.snap = { point: snap.point, kind: snap.kind }
      o.lines.push(...guideLines(snap.guides))
    }
    const end = target.value
    if (start.value && end) {
      o.lines.push({ from: start.value, to: end, style: 'preview' })
      const mid = { x: (start.value.x + end.x) / 2, y: (start.value.y + end.y) / 2 }
      const len = distance(start.value, end)
      const angle = Math.round(((-angleDeg(sub(end, start.value)) % 360) + 360) % 360)
      o.labels.push({
        at: mid,
        text: typed.value ? `${typed.value}▏` : `${ctx.length(len)} · ${angle}°`,
        style: typed.value ? 'input' : 'default',
      })
    }
    return o
  })

  const hint = computed(() =>
    start.value
      ? 'Click to place the next corner · type a length + Enter · double-click or Esc to finish'
      : `Click to start a ${mode} · hold Alt to turn snapping off`,
  )

  function endChain() {
    start.value = null
    first.value = null
    typed.value = ''
  }

  function place(point: Vec2) {
    if (!start.value) {
      start.value = point
      first.value = point
      return
    }
    if (distance(start.value, point) < ctx.viewport.px(2)) return
    const from = start.value
    ctx.changeLevel(mode === 'fence' ? 'Draw fence' : 'Draw wall', (level) => {
      addWall(level, from, point, wallOptions())
    })
    typed.value = ''
    const closed = first.value && distance(first.value, point) < 1e-6
    if (closed) endChain()
    else start.value = point
  }

  return {
    cursor: 'crosshair',
    overlay,
    hint,
    onPointerMove(e) {
      current.value = ctx.snap(e.point, { from: start.value ?? undefined }, e)
    },
    onPointerDown(e) {
      if (e.button === 2) {
        endChain()
        return
      }
      if (e.button !== 0) return
      current.value = ctx.snap(e.point, { from: start.value ?? undefined }, e)
      const point = target.value
      if (point) place(point)
    },
    onPointerUp() {},
    onDoubleClick() {
      endChain()
    },
    onKeyDown(e) {
      if (e.key === 'Escape') {
        if (!start.value) return false
        endChain()
        return true
      }
      if (e.key === 'Enter') {
        if (typed.value && target.value) place(target.value)
        else endChain()
        return true
      }
      if (!start.value) return false
      if (e.key === 'Backspace') {
        if (!typed.value) return false
        typed.value = typed.value.slice(0, -1)
        return true
      }
      if (e.key.length === 1 && LENGTH_KEYS.test(e.key) && !e.ctrlKey && !e.metaKey) {
        // Only start typing on a digit, so letter shortcuts still switch tools.
        if (!typed.value && !/[0-9.]/.test(e.key)) return false
        typed.value += e.key
        return true
      }
      return false
    },
    cancel() {
      endChain()
      current.value = null
    },
  }
}
