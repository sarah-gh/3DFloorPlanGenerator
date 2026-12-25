/**
 * Furniture tool: the catalog item in hand follows the pointer, backing onto walls it comes
 * near. Click to place it; Shift-click to place it and keep another in hand.
 * R turns it a quarter turn, Shift+R by 15°; Alt places it freely.
 */
import { computed } from 'vue'
import { footprint } from '@/core/furniture/placement'
import { useFurnitureStore, WALL_SNAP } from '@/stores/furniture'
import { SNAP_PIXELS, type ToolContext } from './context'
import { emptyOverlay, type Overlay, type PlanTool } from './types'

export function createFurnitureTool(ctx: ToolContext): PlanTool {
  const hand = useFurnitureStore()

  const overlay = computed<Overlay>(() => {
    const o = emptyOverlay()
    const g = hand.ghost
    if (!g) return o
    o.polygons.push({
      points: footprint(g.catalogId, g.position, g.rotation),
      style: g.blocked ? 'invalid' : 'preview',
    })
    return o
  })

  return {
    cursor: 'crosshair',
    overlay,
    hint: computed(() =>
      hand.def
        ? `Placing ${hand.def.name} · click to place · Shift-click: place another · R: rotate · Alt: no snapping · Esc: done`
        : 'Pick an item from the catalog on the right',
    ),
    onPointerMove(e) {
      hand.hover(e.point, e.alt, Math.max(WALL_SNAP, ctx.viewport.px(SNAP_PIXELS)))
    },
    onPointerDown(e) {
      if (e.button !== 0) return
      hand.hover(e.point, e.alt, Math.max(WALL_SNAP, ctx.viewport.px(SNAP_PIXELS)))
      hand.place(e.shift)
    },
    onPointerUp() {},
    onPointerLeave() {
      hand.leave()
    },
    onKeyDown(e) {
      if (e.key === 'Escape') {
        // Put the item back first; with empty hands, close the catalog.
        if (hand.catalogId) hand.drop()
        else ctx.editor.tool = 'select'
        return true
      }
      if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey && hand.catalogId) {
        hand.rotateHand(e.shiftKey ? 15 : 90)
        return true
      }
      return false
    },
    cancel() {
      hand.cancel()
    },
  }
}
