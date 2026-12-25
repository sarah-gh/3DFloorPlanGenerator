/**
 * Measure tool: drag between two points to see the distance. Nothing is added to the plan.
 */
import { computed, ref } from 'vue'
import { distance } from '@/core/geometry/vec2'
import type { Vec2 } from '@/core/model/types'
import type { SnapResult } from '@/core/plan/snap'
import type { ToolContext } from './context'
import { emptyOverlay, type Overlay, type PlanTool } from './types'

export function createMeasureTool(ctx: ToolContext): PlanTool {
  const start = ref<Vec2 | null>(null)
  const end = ref<Vec2 | null>(null)
  const dragging = ref(false)
  const current = ref<SnapResult | null>(null)

  const overlay = computed<Overlay>(() => {
    const o = emptyOverlay()
    if (current.value) o.snap = { point: current.value.point, kind: current.value.kind }
    if (start.value && end.value) {
      o.lines.push({ from: start.value, to: end.value, style: 'measure' })
      o.labels.push({
        at: { x: (start.value.x + end.value.x) / 2, y: (start.value.y + end.value.y) / 2 },
        text: ctx.length(distance(start.value, end.value)),
      })
    }
    return o
  })

  return {
    cursor: 'crosshair',
    overlay,
    hint: computed(() => 'Drag to measure a distance'),
    onPointerMove(e) {
      current.value = ctx.snap(e.point, { from: dragging.value ? start.value! : undefined }, e)
      if (dragging.value) end.value = current.value.point
    },
    onPointerDown(e) {
      if (e.button !== 0) return
      const p = ctx.snap(e.point, {}, e).point
      start.value = p
      end.value = p
      dragging.value = true
    },
    onPointerUp() {
      dragging.value = false
    },
    onKeyDown(e) {
      if (e.key !== 'Escape' || !start.value) return false
      start.value = null
      end.value = null
      return true
    },
    cancel() {
      start.value = null
      end.value = null
      dragging.value = false
      current.value = null
    },
  }
}
