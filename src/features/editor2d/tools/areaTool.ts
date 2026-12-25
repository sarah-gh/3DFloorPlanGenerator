/**
 * Outdoor area tool: drag a rectangle, or click corner by corner and close the shape by
 * clicking the first corner, double-clicking or pressing Enter. The area gets the surface
 * picked in the tool options (lawn, patio, path...).
 */
import { computed, ref } from 'vue'
import { distance } from '@/core/geometry/vec2'
import { addArea, AREA_PRESETS } from '@/core/operations/areas'
import type { Id, Vec2 } from '@/core/model/types'
import type { SnapResult } from '@/core/plan/snap'
import type { ToolContext } from './context'
import { emptyOverlay, guideLines, type Overlay, type PlanTool } from './types'

const rectangle = (a: Vec2, b: Vec2): Vec2[] => [
  { x: a.x, y: a.y },
  { x: b.x, y: a.y },
  { x: b.x, y: b.y },
  { x: a.x, y: b.y },
]

export function createAreaTool(ctx: ToolContext): PlanTool {
  const points = ref<Vec2[]>([])
  const current = ref<SnapResult | null>(null)
  /** Where the button went down, while it is down: a drag draws a rectangle. */
  const pressAt = ref<Vec2 | null>(null)

  const preset = () => AREA_PRESETS.find((p) => p.id === ctx.editor.areaPreset) ?? AREA_PRESETS[0]!

  const dragging = computed(
    () =>
      !!pressAt.value &&
      points.value.length === 0 &&
      !!current.value &&
      distance(pressAt.value, current.value.point) > ctx.viewport.px(8),
  )

  const overlay = computed<Overlay>(() => {
    const o = emptyOverlay()
    const snap = current.value
    if (snap) {
      o.snap = { point: snap.point, kind: snap.kind }
      o.lines.push(...guideLines(snap.guides))
    }
    if (dragging.value && pressAt.value && snap) {
      o.polygons.push({ points: rectangle(pressAt.value, snap.point), style: 'preview' })
    } else if (points.value.length > 0) {
      const pts = snap ? [...points.value, snap.point] : points.value
      if (pts.length >= 3) o.polygons.push({ points: pts, style: 'preview' })
      for (let i = 0; i + 1 < pts.length; i++) {
        o.lines.push({ from: pts[i]!, to: pts[i + 1]!, style: 'preview' })
      }
    }
    return o
  })

  function finish(shape: Vec2[]) {
    const p = preset()
    let id: Id | null = null
    ctx.changeLevel(`Add ${p.name.toLowerCase()}`, (lv) => {
      id = addArea(lv, shape, p.finish, p.name)
    })
    if (id) ctx.selection.select({ kind: 'area', id })
    points.value = []
  }

  const closes = (p: Vec2) =>
    points.value.length >= 3 && distance(points.value[0]!, p) <= ctx.viewport.px(10)

  return {
    cursor: 'crosshair',
    overlay,
    hint: computed(() =>
      points.value.length > 0
        ? 'Click the next corner · click the first corner, double-click or Enter to finish · Esc to cancel'
        : `Drag a rectangle, or click corner by corner, to add a ${preset().name.toLowerCase()}`,
    ),
    onPointerMove(e) {
      current.value = ctx.snap(e.point, { from: points.value.at(-1) }, e)
    },
    onPointerDown(e) {
      if (e.button !== 0) return
      const p = ctx.snap(e.point, { from: points.value.at(-1) }, e).point
      pressAt.value = p
    },
    onPointerUp(e) {
      const start = pressAt.value
      pressAt.value = null
      if (!start || e.button !== 0) return
      const p = ctx.snap(e.point, { from: points.value.at(-1) }, e).point
      if (points.value.length === 0 && distance(start, p) > ctx.viewport.px(8)) {
        finish(rectangle(start, p))
        return
      }
      if (closes(p)) {
        finish(points.value)
        return
      }
      const last = points.value.at(-1)
      if (!last || distance(last, p) > ctx.viewport.px(2)) points.value = [...points.value, p]
    },
    onDoubleClick() {
      if (points.value.length >= 3) finish(points.value)
    },
    onKeyDown(e) {
      if (e.key === 'Enter' && points.value.length >= 3) {
        finish(points.value)
        return true
      }
      if (e.key === 'Escape') {
        if (points.value.length === 0) {
          ctx.editor.tool = 'select'
          return true
        }
        points.value = []
        return true
      }
      if (e.key === 'Backspace' && points.value.length > 0) {
        points.value = points.value.slice(0, -1)
        return true
      }
      return false
    },
    cancel() {
      points.value = []
      pressAt.value = null
      current.value = null
    },
  }
}
