import { snapPoint, type SnapOptions, type SnapResult } from '@/core/plan/snap'
import { formatLength } from '@/core/units/length'
import type { Vec2 } from '@/core/model/types'
import { useEditorStore } from '@/stores/editor'
import { usePlanStore } from '@/stores/plan'
import { useProjectStore } from '@/stores/project'
import { useSelectionStore } from '@/stores/selection'
import type { ViewportApi } from '../viewport'

/** Snap distance in screen pixels. */
export const SNAP_PIXELS = 10
/** Pick distance in screen pixels. */
export const PICK_PIXELS = 6

/** What every tool needs: the stores, the viewport, and snapping with the user's settings. */
export function createToolContext(viewport: ViewportApi) {
  const project = useProjectStore()
  const editor = useEditorStore()
  const plan = usePlanStore()
  const selection = useSelectionStore()

  function snap(
    raw: Vec2,
    extra: Partial<SnapOptions> = {},
    modifiers: { alt?: boolean } = {},
  ): SnapResult {
    if (modifiers.alt) return { point: raw, kind: 'free', guides: [] }
    return snapPoint(plan.level, raw, {
      ...editor.snap,
      tolerance: viewport.px(SNAP_PIXELS),
      ...extra,
    })
  }

  const length = (cm: number) => formatLength(cm, project.project.settings.units)

  /** Changes the active level. */
  const changeLevel = (label: string, recipe: Parameters<typeof project.changeLevel>[2]) =>
    project.changeLevel(label, editor.activeLevelId, recipe)

  return { project, editor, plan, selection, viewport, snap, length, changeLevel }
}

export type ToolContext = ReturnType<typeof createToolContext>
