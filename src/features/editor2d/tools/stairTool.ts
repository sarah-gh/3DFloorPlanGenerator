/**
 * Stairs tool: a flight follows the pointer; click to place it. It climbs toward the arrow,
 * up to the floor above. R turns it a quarter, Shift+R by 15°.
 */
import { computed, ref } from 'vue'
import { normalizeAngle } from '@/core/furniture/placement'
import { levelAbove } from '@/core/operations/levels'
import { addStair, stairFootprint } from '@/core/operations/stairs'
import type { Id, Vec2 } from '@/core/model/types'
import type { ToolContext } from './context'
import { emptyOverlay, type Overlay, type PlanTool } from './types'

export function createStairTool(ctx: ToolContext): PlanTool {
  const position = ref<Vec2 | null>(null)
  const rotation = ref(0)

  const ghost = computed(() =>
    position.value
      ? { position: position.value, rotation: rotation.value, ...ctx.editor.stairOptions }
      : null,
  )

  const overlay = computed<Overlay>(() => {
    const o = emptyOverlay()
    const g = ghost.value
    if (!g) return o
    const [tl, tr, br, bl] = stairFootprint(g)
    o.polygons.push({ points: [tl!, tr!, br!, bl!], style: 'preview' })
    // An arrow from the bottom step to the top one.
    const bottom = { x: (bl!.x + br!.x) / 2, y: (bl!.y + br!.y) / 2 }
    const top = { x: (tl!.x + tr!.x) / 2, y: (tl!.y + tr!.y) / 2 }
    o.lines.push({ from: bottom, to: top, style: 'preview' })
    o.labels.push({ at: top, text: 'Up' })
    return o
  })

  const snapPoint = (p: Vec2, alt: boolean): Vec2 => {
    const g = ctx.editor.snap.grid && !alt ? ctx.editor.snap.gridSize : 0
    return g ? { x: Math.round(p.x / g) * g, y: Math.round(p.y / g) * g } : p
  }

  return {
    cursor: 'crosshair',
    overlay,
    hint: computed(() => {
      const top = !levelAbove(ctx.project.project, ctx.editor.activeLevelId)
      return `Click to place stairs · R: rotate${
        top ? ' · there is no floor above yet: add one in the floor switcher' : ''
      } · Esc: done`
    }),
    onPointerMove(e) {
      position.value = snapPoint(e.point, e.alt)
    },
    onPointerDown(e) {
      if (e.button !== 0) return
      const g = { ...ctx.editor.stairOptions }
      const at = snapPoint(e.point, e.alt)
      let id: Id | null = null
      ctx.changeLevel('Add stairs', (lv) => {
        id = addStair(lv, at, rotation.value, g)
      })
      if (id) ctx.selection.select({ kind: 'stair', id })
      ctx.editor.tool = 'select'
    },
    onPointerUp() {},
    onPointerLeave() {
      position.value = null
    },
    onKeyDown(e) {
      if (e.key === 'Escape') {
        ctx.editor.tool = 'select'
        return true
      }
      if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) {
        rotation.value = normalizeAngle(rotation.value + (e.shiftKey ? 15 : 90))
        return true
      }
      return false
    },
    cancel() {
      position.value = null
    },
  }
}
