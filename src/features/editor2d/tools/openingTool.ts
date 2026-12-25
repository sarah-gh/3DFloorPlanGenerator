/**
 * Door, window and arch tools: hover a wall to preview, click to place.
 */
import { computed, ref } from 'vue'
import { addOpening, swingIntoRoom } from '@/core/operations/openings'
import type { OpeningKind } from '@/core/model/types'
import type { ToolContext } from './context'
import { findOpeningSpot, type OpeningSpot } from './openingPlacement'
import { emptyOverlay, type Overlay, type PlanTool } from './types'

const CATALOG_DEFAULTS: Record<OpeningKind, string> = {
  door: 'door-single',
  window: 'window-standard',
  arch: 'arch-standard',
}

const LABELS: Record<OpeningKind, string> = { door: 'door', window: 'window', arch: 'arch' }

export function createOpeningTool(ctx: ToolContext, kind: OpeningKind): PlanTool {
  const spot = ref<OpeningSpot | null>(null)
  const options = () => ctx.editor.openingOptions[kind]

  const overlay = computed<Overlay>(() => {
    const o = emptyOverlay()
    if (spot.value) {
      o.polygons.push({
        points: spot.value.polygon,
        style: spot.value.fits ? 'preview' : 'invalid',
      })
      const p = spot.value.polygon
      o.labels.push({
        at: { x: (p[0]!.x + p[2]!.x) / 2, y: (p[0]!.y + p[2]!.y) / 2 },
        text: spot.value.fits ? ctx.length(options().width) : "Doesn't fit here",
      })
    }
    return o
  })

  const hint = computed(() => `Hover a wall and click to place a ${LABELS[kind]}`)

  const locate = (point: { x: number; y: number }, alt: boolean) =>
    findOpeningSpot(
      ctx.plan.level,
      point,
      options().width,
      ctx.viewport.px(14),
      ctx.editor.snap.grid && !alt ? ctx.editor.snap.gridSize : null,
    )

  return {
    cursor: 'copy',
    overlay,
    hint,
    onPointerMove(e) {
      spot.value = locate(e.point, e.alt)
    },
    onPointerDown(e) {
      if (e.button !== 0) return
      const s = locate(e.point, e.alt)
      if (!s?.fits) return
      const { width, height, sillHeight } = options()
      let id: string | null = null
      ctx.changeLevel(`Add ${LABELS[kind]}`, (level) => {
        id = addOpening(level, {
          wallId: s.wallId,
          kind,
          catalogId: CATALOG_DEFAULTS[kind],
          offset: s.offset,
          width,
          height,
          sillHeight,
        })
        if (id) swingIntoRoom(level, id)
      })
      if (id) ctx.selection.select({ kind: 'opening', id })
      spot.value = locate(e.point, e.alt)
    },
    onPointerUp() {},
    cancel() {
      spot.value = null
    },
  }
}
