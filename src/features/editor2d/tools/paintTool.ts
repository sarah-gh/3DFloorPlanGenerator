/**
 * Paint tool: hover a wall face or a floor to preview the brush on it, click to paint.
 * Shift paints every wall of the room (or the whole outside); Alt picks up a finish.
 */
import { computed, ref } from 'vue'
import { CATEGORY_LABELS } from '@/core/materials/catalog'
import { paintTargetAt, type PaintTarget } from '@/core/operations/paint'
import type { Vec2 } from '@/core/model/types'
import { usePaintStore } from '@/stores/paint'
import { PICK_PIXELS, type ToolContext } from './context'
import { emptyOverlay, type Overlay, type PlanPointerEvent, type PlanTool } from './types'

export function createPaintTool(ctx: ToolContext): PlanTool {
  const brush = usePaintStore()
  const pointer = ref<Vec2 | null>(null)
  const eyedropper = ref(false)

  const targetAt = (e: PlanPointerEvent): PaintTarget | null =>
    paintTargetAt(
      ctx.plan.level,
      { rooms: ctx.plan.rooms, sides: ctx.plan.sides },
      e.point,
      ctx.viewport.px(PICK_PIXELS),
      e.shift,
    )

  const overlay = computed<Overlay>(() => {
    const o = emptyOverlay()
    const t = brush.target
    if (!t) return o
    if (t.kind === 'wall-face') {
      const outline = ctx.plan.outlines.get(t.wallId)
      if (outline) {
        const [start, sRight, eRight, end, eLeft, sLeft] = outline.polygon
        const points =
          t.side === 'right' ? [start!, sRight!, eRight!, end!] : [end!, eLeft!, sLeft!, start!]
        o.polygons.push({ points, style: brush.blocked ? 'invalid' : 'preview' })
      }
    } else if (t.kind === 'floor') {
      const room = ctx.plan.rooms.find((r) => r.key === t.roomKey)
      if (room)
        o.polygons.push({ points: room.face.polygon, style: brush.blocked ? 'invalid' : 'preview' })
    }
    if (brush.blocked && pointer.value) {
      o.labels.push({
        at: pointer.value,
        text: `${brush.material.name} can't go on ${brush.blocked}s`,
      })
    }
    return o
  })

  return {
    cursor: 'crosshair',
    overlay,
    hint: computed(() => {
      if (eyedropper.value) return 'Click a surface to pick up its finish'
      const name = `${brush.material.name} (${CATEGORY_LABELS[brush.material.category]})`
      return `Painting with ${name} · click a wall face or floor · Shift: whole room · Alt: pick up a finish`
    }),
    onPointerMove(e) {
      pointer.value = e.point
      eyedropper.value = e.alt
      brush.hover(e.alt ? null : targetAt(e))
    },
    onPointerDown(e) {
      if (e.button !== 0) return
      const t = targetAt(e)
      if (!t) return
      if (e.alt) brush.pick(t)
      else brush.apply(t)
    },
    onPointerUp() {},
    onPointerLeave() {
      pointer.value = null
      brush.leave()
    },
    onKeyDown(e) {
      if (e.key === 'Escape') {
        ctx.editor.tool = 'select'
        return true
      }
      return false
    },
    cancel() {
      pointer.value = null
      eyedropper.value = false
      brush.leave()
    },
  }
}
