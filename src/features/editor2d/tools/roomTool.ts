/**
 * Room tool: drag (or click two opposite corners) to build a rectangular room of four walls.
 */
import { computed, ref } from 'vue'
import { addWall } from '@/core/operations/walls'
import { distance } from '@/core/geometry/vec2'
import type { Vec2 } from '@/core/model/types'
import type { SnapResult } from '@/core/plan/snap'
import type { ToolContext } from './context'
import { emptyOverlay, guideLines, type Overlay, type PlanTool } from './types'

const corners = (a: Vec2, b: Vec2): Vec2[] => [
  { x: a.x, y: a.y },
  { x: b.x, y: a.y },
  { x: b.x, y: b.y },
  { x: a.x, y: b.y },
]

export function createRoomTool(ctx: ToolContext): PlanTool {
  const start = ref<Vec2 | null>(null)
  const current = ref<SnapResult | null>(null)

  const overlay = computed<Overlay>(() => {
    const o = emptyOverlay()
    const snap = current.value
    if (snap) {
      o.snap = { point: snap.point, kind: snap.kind }
      o.lines.push(...guideLines(snap.guides))
    }
    if (start.value && snap) {
      const a = start.value
      const b = snap.point
      o.polygons.push({ points: corners(a, b), style: 'preview' })
      o.labels.push({
        at: { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) },
        text: ctx.length(Math.abs(b.x - a.x)),
      })
      o.labels.push({
        at: { x: Math.max(a.x, b.x), y: (a.y + b.y) / 2 },
        text: ctx.length(Math.abs(b.y - a.y)),
      })
    }
    return o
  })

  const hint = computed(() =>
    start.value
      ? 'Release or click to place the opposite corner · Esc to cancel'
      : 'Drag to draw a room',
  )

  function build(a: Vec2, b: Vec2) {
    if (Math.abs(a.x - b.x) < 1 || Math.abs(a.y - b.y) < 1) return
    const pts = corners(a, b)
    ctx.changeLevel('Draw room', (level) => {
      for (let i = 0; i < 4; i++) {
        addWall(level, pts[i]!, pts[(i + 1) % 4]!, {
          thickness: ctx.editor.wallOptions.thickness,
          kind: ctx.editor.wallOptions.kind,
        })
      }
    })
    start.value = null
  }

  return {
    cursor: 'crosshair',
    overlay,
    hint,
    onPointerMove(e) {
      current.value = ctx.snap(e.point, {}, e)
    },
    onPointerDown(e) {
      if (e.button !== 0) {
        start.value = null
        return
      }
      const p = ctx.snap(e.point, {}, e).point
      if (!start.value) start.value = p
      else build(start.value, p)
    },
    onPointerUp(e) {
      if (!start.value || e.button !== 0) return
      const p = ctx.snap(e.point, {}, e).point
      // A drag places the room on release; a click waits for a second click.
      if (distance(start.value, p) > ctx.viewport.px(8)) build(start.value, p)
    },
    onKeyDown(e) {
      if (e.key !== 'Escape' || !start.value) return false
      start.value = null
      return true
    },
    cancel() {
      start.value = null
      current.value = null
    },
  }
}
