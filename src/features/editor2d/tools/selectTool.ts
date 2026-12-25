/**
 * Select tool: click to select, Shift-click to add, drag on empty space for a selection box.
 *
 * Dragging moves what is under the pointer:
 * - a corner moves alone (and joins another corner or wall it is dropped on),
 * - a wall moves sideways, keeping its direction,
 * - a door or window slides along its wall, or onto another wall,
 * - a room moves with all its corners,
 * - furniture moves (all selected items together), a single item backing onto walls it
 *   comes near; R turns it while dragging. An item dropped into a wall goes back.
 * The whole drag is one undo step; Escape during a drag reverts it.
 */
import { computed, ref } from 'vue'
import { getWallSegment, getWallsAtNode, findNodeNear } from '@/core/model/queries'
import { mergeNodes, moveNode, splitWall } from '@/core/operations/walls'
import { updateOpening } from '@/core/operations/openings'
import { footprint } from '@/core/furniture/placement'
import { moveStair } from '@/core/operations/stairs'
import { moveArea } from '@/core/operations/areas'
import { useFurnitureStore, WALL_SNAP } from '@/stores/furniture'
import { hitTest, itemsInRect, type Hit } from '@/core/plan/hitTest'
import { dot, distance, normalize, perpendicular, sub } from '@/core/geometry/vec2'
import type { Id, Vec2 } from '@/core/model/types'
import type { SnapResult } from '@/core/plan/snap'
import { PICK_PIXELS, type ToolContext } from './context'
import { findOpeningSpot } from './openingPlacement'
import { emptyOverlay, guideLines, type Overlay, type PlanTool } from './types'

type Drag =
  | { kind: 'node'; nodeId: Id; snap: SnapResult | null }
  | { kind: 'wall'; nodes: Map<Id, Vec2>; normal: Vec2 }
  | { kind: 'opening'; openingId: Id }
  | { kind: 'room'; nodes: Map<Id, Vec2> }
  | { kind: 'stair'; id: Id; start: Vec2 }
  | { kind: 'area'; id: Id; start: Vec2[] }
  /** Furniture drags are run by the furniture store, shared with the 3D view. */
  | { kind: 'furniture' }
  | { kind: 'marquee'; additive: boolean }

const DRAG_LABELS: Record<Exclude<Drag['kind'], 'marquee' | 'furniture'>, string> = {
  node: 'Move corner',
  wall: 'Move wall',
  opening: 'Move opening',
  room: 'Move room',
  stair: 'Move stairs',
  area: 'Move area',
}

export function createSelectTool(ctx: ToolContext): PlanTool {
  const pressAt = ref<Vec2 | null>(null)
  const pointer = ref<Vec2 | null>(null)
  const drag = ref<Drag | null>(null)
  const pending = ref<{ hit: Hit | null; additive: boolean } | null>(null)
  let transactionOpen = false
  const furniture = useFurnitureStore()

  const level = () => ctx.plan.level
  const roundGrid = (v: number) =>
    ctx.editor.snap.grid ? Math.round(v / ctx.editor.snap.gridSize) * ctx.editor.snap.gridSize : v

  const overlay = computed<Overlay>(() => {
    const o = emptyOverlay()
    const d = drag.value
    if (d?.kind === 'marquee' && pressAt.value && pointer.value) {
      const a = pressAt.value
      const b = pointer.value
      o.polygons.push({
        points: [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }],
        style: 'marquee',
      })
    }
    const moving = furniture.moving
    if (d?.kind === 'furniture' && moving) {
      for (const id of moving.ids) {
        const item = level().furniture[id]
        if (!item) continue
        o.polygons.push({
          points: footprint(item.catalogId, item.position, item.rotation, item.size),
          style: moving.blocked ? 'invalid' : 'preview',
        })
      }
    }
    if (d?.kind === 'node' && d.snap) {
      o.snap = { point: d.snap.point, kind: d.snap.kind }
      o.lines.push(...guideLines(d.snap.guides))
    }
    return o
  })

  const hint = computed(() => {
    if (drag.value?.kind === 'furniture')
      return 'Release to drop · R: rotate · Alt: no snapping · Esc to cancel'
    if (drag.value && drag.value.kind !== 'marquee') return 'Release to drop · Esc to cancel'
    if (ctx.selection.items.some((i) => i.kind === 'furniture'))
      return 'Drag to move · , and . rotate · Ctrl+D duplicates · Delete removes'
    return 'Click to select · drag to move · Shift-click to add · drag on empty space to box-select'
  })

  function ensureTransaction(kind: keyof typeof DRAG_LABELS) {
    if (transactionOpen) return
    ctx.project.begin(DRAG_LABELS[kind])
    transactionOpen = true
  }

  function startDrag(hit: Hit | null, additive: boolean): Drag {
    const lv = level()
    if (!hit) return { kind: 'marquee', additive }
    if (hit.kind === 'node') return { kind: 'node', nodeId: hit.id, snap: null }
    if (hit.kind === 'opening') return { kind: 'opening', openingId: hit.id }
    if (hit.kind === 'furniture') {
      furniture.startMove(hit.id)
      return { kind: 'furniture' }
    }
    if (hit.kind === 'stair')
      return { kind: 'stair', id: hit.id, start: lv.stairs[hit.id]!.position }
    if (hit.kind === 'area') return { kind: 'area', id: hit.id, start: lv.areas[hit.id]!.points }
    if (hit.kind === 'wall') {
      const wall = lv.walls[hit.id]!
      const { start, end } = getWallSegment(lv, wall)
      const nodes = new Map<Id, Vec2>([
        [wall.startNodeId, start],
        [wall.endNodeId, end],
      ])
      return { kind: 'wall', nodes, normal: perpendicular(normalize(sub(end, start))) }
    }
    const room = ctx.plan.rooms.find((r) => r.id === hit.id)
    const nodes = new Map<Id, Vec2>()
    for (const id of room?.face.nodeIds ?? []) nodes.set(id, lv.nodes[id]!.position)
    return { kind: 'room', nodes }
  }

  function applyDrag(d: Drag, raw: Vec2, alt: boolean) {
    const origin = pressAt.value!
    if (d.kind === 'marquee') return

    if (d.kind === 'node') {
      const exclude = new Set(getWallsAtNode(level(), d.nodeId).map((w) => w.id))
      d.snap = ctx.snap(
        raw,
        { excludeNodeIds: new Set([d.nodeId]), excludeWallIds: exclude },
        { alt },
      )
      const target = d.snap.point
      ensureTransaction('node')
      ctx.changeLevel('Move corner', (lv) => moveNode(lv, d.nodeId, target))
      return
    }

    if (d.kind === 'wall') {
      const shift = alt
        ? dot(sub(raw, origin), d.normal)
        : roundGrid(dot(sub(raw, origin), d.normal))
      ensureTransaction('wall')
      ctx.changeLevel('Move wall', (lv) => {
        for (const [id, p] of d.nodes) {
          moveNode(lv, id, { x: p.x + d.normal.x * shift, y: p.y + d.normal.y * shift })
        }
      })
      return
    }

    if (d.kind === 'room') {
      const dx = alt ? raw.x - origin.x : roundGrid(raw.x - origin.x)
      const dy = alt ? raw.y - origin.y : roundGrid(raw.y - origin.y)
      ensureTransaction('room')
      ctx.changeLevel('Move room', (lv) => {
        for (const [id, p] of d.nodes) moveNode(lv, id, { x: p.x + dx, y: p.y + dy })
      })
      return
    }

    if (d.kind === 'stair' || d.kind === 'area') {
      const dx = alt ? raw.x - origin.x : roundGrid(raw.x - origin.x)
      const dy = alt ? raw.y - origin.y : roundGrid(raw.y - origin.y)
      ensureTransaction(d.kind)
      ctx.changeLevel(DRAG_LABELS[d.kind], (lv) => {
        if (d.kind === 'stair') moveStair(lv, d.id, { x: d.start.x + dx, y: d.start.y + dy })
        else moveArea(lv, d.id, d.start, { x: dx, y: dy })
      })
      return
    }

    if (d.kind === 'furniture') {
      furniture.moveBy(sub(raw, origin), alt, Math.max(WALL_SNAP, ctx.viewport.px(10)))
      return
    }

    const opening = level().openings[d.openingId]
    if (!opening) return
    const spot = findOpeningSpot(
      level(),
      raw,
      opening.width,
      ctx.viewport.px(20),
      ctx.editor.snap.grid && !alt ? ctx.editor.snap.gridSize : null,
      opening.id,
    )
    if (!spot?.fits) return
    ensureTransaction('opening')
    ctx.changeLevel('Move opening', (lv) =>
      updateOpening(lv, d.openingId, { wallId: spot.wallId, offset: spot.offset }),
    )
  }

  /** After dropping a corner: join it to the corner or wall it was dropped on. */
  function finishNodeDrag(d: Extract<Drag, { kind: 'node' }>) {
    const snap = d.snap
    if (!snap) return
    ctx.changeLevel('Move corner', (lv) => {
      if (!lv.nodes[d.nodeId]) return
      if (snap.kind === 'node' && snap.nodeId && lv.nodes[snap.nodeId]) {
        mergeNodes(lv, d.nodeId, snap.nodeId)
      } else if (snap.kind === 'wall' && snap.wallId && lv.walls[snap.wallId]) {
        const middle = splitWall(lv, snap.wallId, snap.point)
        mergeNodes(lv, d.nodeId, middle)
      } else {
        // Dropped next to a corner that appeared while dragging (another moved corner).
        const near = findNodeNear(lv, snap.point, 0.5)
        if (near && near !== d.nodeId) mergeNodes(lv, d.nodeId, near)
      }
    })
  }

  function endGesture(commit: boolean) {
    if (drag.value?.kind === 'furniture') furniture.endMove(commit)
    if (transactionOpen) {
      if (commit) ctx.project.commit()
      else ctx.project.cancel()
      transactionOpen = false
    }
    drag.value = null
    pressAt.value = null
    pending.value = null
  }

  return {
    cursor: 'default',
    overlay,
    hint,
    onPointerDown(e) {
      if (e.button !== 0) return
      const hit = hitTest(level(), ctx.plan.rooms, e.point, ctx.viewport.px(PICK_PIXELS))
      pressAt.value = e.point
      pointer.value = e.point
      pending.value = { hit, additive: e.shift }
      if (hit && !ctx.selection.isSelected(hit.kind, hit.id)) {
        ctx.selection.select(hit, e.shift)
      }
    },
    onPointerMove(e) {
      pointer.value = e.point
      if (!pressAt.value) {
        const hit = hitTest(level(), ctx.plan.rooms, e.point, ctx.viewport.px(PICK_PIXELS))
        ctx.selection.hover = hit
        return
      }
      if (!drag.value) {
        if (distance(e.point, pressAt.value) < ctx.viewport.px(4)) return
        drag.value = startDrag(pending.value?.hit ?? null, pending.value?.additive ?? false)
      }
      applyDrag(drag.value, e.point, e.alt)
    },
    onPointerUp(e) {
      if (!pressAt.value) return
      const d = drag.value
      if (!d) {
        // A click without a drag.
        const hit = pending.value?.hit ?? null
        if (!hit && !e.shift) ctx.selection.clear()
        else if (hit && !e.shift) ctx.selection.select(hit)
      } else if (d.kind === 'marquee') {
        const hits = itemsInRect(level(), pressAt.value, e.point)
        ctx.selection.set(d.additive ? [...ctx.selection.items, ...hits] : hits)
      } else if (d.kind === 'node') {
        finishNodeDrag(d)
      }
      endGesture(true)
    },
    onKeyDown(e) {
      const d = drag.value
      if (d?.kind === 'furniture' && e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) {
        furniture.turnMove(e.shiftKey ? 15 : 90)
        return true
      }
      if (e.key !== 'Escape') return false
      if (drag.value || pressAt.value) {
        endGesture(false)
        return true
      }
      if (!ctx.selection.isEmpty) {
        ctx.selection.clear()
        return true
      }
      return false
    },
    cancel() {
      endGesture(false)
      ctx.selection.hover = null
    },
  }
}
