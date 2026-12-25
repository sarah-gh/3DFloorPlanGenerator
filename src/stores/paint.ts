import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { getMaterial, type SurfaceKind } from '@/core/materials/catalog'
import type { SurfaceFinish } from '@/core/model/types'
import {
  paint,
  readFinish,
  surfaceOf,
  targetKey,
  type PaintContext,
  type PaintTarget,
} from '@/core/operations/paint'
import { useEditorStore } from './editor'
import { usePlanStore } from './plan'
import { useProjectStore } from './project'

const RECENT_COUNT = 10

/**
 * The paint brush: the finish it holds, recent finishes, and painting with a live preview.
 * Both the 2D paint tool and the 3D view call `hover`, `apply` and `pick`.
 */
export const usePaintStore = defineStore('paint', () => {
  const project = useProjectStore()
  const editor = useEditorStore()
  const plan = usePlanStore()

  const finish = ref<SurfaceFinish>({ materialId: 'paint', color: '#e8c7c0' })
  const recent = ref<SurfaceFinish[]>([])
  /** The surface under the pointer, while the paint tool is active. */
  const target = ref<PaintTarget | null>(null)
  /** Set when the brush's material cannot go on the hovered surface. */
  const blocked = ref<SurfaceKind | null>(null)

  const material = computed(() => getMaterial(finish.value.materialId))

  const context = (): PaintContext => ({
    rooms: plan.rooms,
    sides: plan.sides,
    settings: project.project.settings,
  })

  const fits = (t: PaintTarget) => material.value.surfaces.includes(surfaceOf(t))

  function setFinish(next: SurfaceFinish) {
    finish.value = { ...next }
    // Show the new brush on the surface the pointer is over right away.
    const t = target.value
    target.value = null
    hover(t)
  }

  /** Shows the brush on `t` as a preview (or clears the preview for null). */
  function hover(t: PaintTarget | null) {
    if (targetKey(t) === targetKey(target.value)) return
    target.value = t
    if (!t) {
      blocked.value = null
      project.clearPreview()
      return
    }
    if (!fits(t)) {
      blocked.value = surfaceOf(t)
      project.clearPreview()
      return
    }
    blocked.value = null
    const brush = { ...finish.value }
    // Work out the change against the real document, not the previous preview.
    project.clearPreview()
    const ctx = context()
    project.preview('Paint', (d) => void paint(d.levels[editor.activeLevelId]!, t, brush, ctx))
  }

  /** Paints the hovered surface (keeps the preview as one undo step). */
  function apply(t: PaintTarget) {
    if (!fits(t)) return false
    if (project.previewing && targetKey(t) === targetKey(target.value)) {
      project.commitPreview()
    } else {
      const brush = { ...finish.value }
      const ctx = context()
      project.change('Paint', (d) => void paint(d.levels[editor.activeLevelId]!, t, brush, ctx))
    }
    remember(finish.value)
    // Painting a floor can give its room a new id, so look at the surface afresh next move.
    target.value = null
    return true
  }

  /** Eyedropper: takes the finish of a surface into the brush. */
  function pick(t: PaintTarget) {
    project.clearPreview()
    const found = readFinish(plan.level, t, context())
    if (found) setFinish(found)
  }

  function remember(f: SurfaceFinish) {
    const same = (a: SurfaceFinish) => a.materialId === f.materialId && a.color === f.color
    recent.value = [{ ...f }, ...recent.value.filter((a) => !same(a))].slice(0, RECENT_COUNT)
  }

  function leave() {
    hover(null)
  }

  // Leaving the paint tool drops any preview.
  watch(
    () => editor.tool,
    (tool) => {
      if (tool !== 'paint') leave()
    },
  )

  return { finish, recent, target, blocked, material, setFinish, hover, apply, pick, leave }
})
