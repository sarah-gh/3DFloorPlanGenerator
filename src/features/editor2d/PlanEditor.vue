<script setup lang="ts">
/**
 * The 2D plan editor: an SVG view of the active level with pan, zoom and the build tools.
 *
 * Pan: middle-drag, or hold Space and drag. Zoom: mouse wheel (around the pointer).
 * On touch screens: one finger works the tool, two fingers pan and pinch to zoom, and a
 * double tap stands in for a double click.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Vec2 } from '@/core/model/types'
import { backgroundBounds } from '@/core/operations/background'
import { useEditorStore } from '@/stores/editor'
import { usePlanStore } from '@/stores/plan'
import { createViewport } from './viewport'
import { createToolContext, PICK_PIXELS } from './tools/context'
import { hitTest } from '@/core/plan/hitTest'
import IconButton from '@/ui/IconButton.vue'
import { useCompactLayout } from '@/ui/useMediaQuery'
import { createTools } from './tools'
import type { PlanPointerEvent } from './tools/types'
import BackgroundLayer from './layers/BackgroundLayer.vue'
import GridLayer from './layers/GridLayer.vue'
import RoomsLayer from './layers/RoomsLayer.vue'
import WallsLayer from './layers/WallsLayer.vue'
import OpeningsLayer from './layers/OpeningsLayer.vue'
import FurnitureLayer from './layers/FurnitureLayer.vue'
import AreasLayer from './layers/AreasLayer.vue'
import StairsLayer from './layers/StairsLayer.vue'
import LevelBelowLayer from './layers/LevelBelowLayer.vue'
import DimensionsLayer from './layers/DimensionsLayer.vue'
import OverlayLayer from './layers/OverlayLayer.vue'

const editor = useEditorStore()
const plan = usePlanStore()

const viewport = createViewport()
const { view, px } = viewport
const ctx = createToolContext(viewport)
const tools = createTools(ctx)
const tool = computed(() => tools[editor.tool])

const host = ref<HTMLDivElement | null>(null)
const compact = useCompactLayout()
/** Panned or zoomed by hand since the last fit: then a resize leaves the view alone. */
let viewTouched = false

/**
 * On a phone, dragging empty space with Select moves the plan (as in map apps) instead of
 * drawing a selection box. Shift-drag still selects with a mouse.
 */
function pansHere(e: PointerLike): boolean {
  if (editor.tool !== 'select' || e.shiftKey) return false
  const point = viewport.toPlan(localPoint(e))
  const hit = hitTest(plan.level, plan.rooms, point, viewport.px(PICK_PIXELS))
  // A room fills the screen on a phone: dragging it would move it by mistake. Tap to select
  // it first, then drag.
  if (hit?.kind === 'room') return !ctx.selection.isSelected('room', hit.id)
  return !hit
}
/** Where a pan started, so letting go without moving counts as a click for the tool. */
let panStart: PointerLike | null = null
let panMoved = false
/** A press that turned out not to pan: give it to the tool as a click. */
function clickTool(e: PointerLike) {
  const pe = toPlanEvent(e)
  tool.value.onPointerDown(pe)
  tool.value.onPointerUp(pe)
}
const spaceDown = ref(false)
const panning = ref<{ x: number; y: number } | null>(null)
const pointerPlan = ref<Vec2 | null>(null)

watch(
  () => editor.tool,
  (_, previous) => {
    if (previous) tools[previous].cancel()
  },
)

const worldTransform = computed(
  () => `translate(${view.offsetX} ${view.offsetY}) scale(${view.scale})`,
)
const cursor = computed(() => {
  if (panning.value) return 'grabbing'
  if (spaceDown.value) return 'grab'
  return tool.value.cursor
})

/** What a plan event needs from a pointer event; a touch may be replayed a little later. */
type PointerLike = Pick<
  MouseEvent,
  'clientX' | 'clientY' | 'button' | 'shiftKey' | 'altKey' | 'ctrlKey' | 'metaKey'
>

function localPoint(e: Pick<MouseEvent, 'clientX' | 'clientY'>): Vec2 {
  const rect = host.value!.getBoundingClientRect()
  return { x: e.clientX - rect.left, y: e.clientY - rect.top }
}

function toPlanEvent(e: PointerLike): PlanPointerEvent {
  return {
    point: viewport.toPlan(localPoint(e)),
    button: e.button,
    shift: e.shiftKey,
    alt: e.altKey,
    ctrl: e.ctrlKey || e.metaKey,
  }
}

// --- Touch -----------------------------------------------------------------------------
/** Fingers on the plan, in client coordinates. */
const touches = new Map<number, { x: number; y: number }>()
/** A first finger not yet handed to the tool: it may turn out to start a pinch. */
let pending: { id: number; event: PointerLike; timer: number } | null = null
/** The tool has the first finger. */
let toolHasTouch = false
let pinch: { distance: number; mid: { x: number; y: number } } | null = null
/** After a pinch, the finger left on the screen does nothing until it lifts. */
let ignoreTouches = false
let lastTap = { time: 0, x: 0, y: 0 }
let lastPointerType = 'mouse'
/** One finger moving the plan, from where it last was. */
let touchPan: { x: number; y: number; moved: boolean; start: PointerLike } | null = null
/** How long a finger waits for a second one before the tool gets it, in ms. */
const TOUCH_DELAY = 110
/** Moving a finger this far (px) hands it to the tool at once. */
const TOUCH_SLOP = 6

const snapshot = (e: PointerEvent): PointerLike => ({
  clientX: e.clientX,
  clientY: e.clientY,
  button: 0,
  shiftKey: false,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
})

function giveTouchToTool() {
  if (!pending) return
  window.clearTimeout(pending.timer)
  const start = pending.event
  pending = null
  if (pansHere(start)) {
    touchPan = { x: start.clientX, y: start.clientY, moved: false, start }
    return
  }
  const pe = toPlanEvent(start)
  toolHasTouch = true
  // A finger has no hover: show the tool where it landed first.
  pointerPlan.value = pe.point
  tool.value.onPointerMove(pe)
  tool.value.onPointerDown(pe)
}

function pinchState() {
  const [a, b] = [...touches.values()] as [{ x: number; y: number }, { x: number; y: number }]
  return {
    distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
    mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
  }
}

function onTouchDown(e: PointerEvent) {
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
  host.value?.setPointerCapture(e.pointerId)
  if (touches.size === 1) {
    ignoreTouches = false
    pending = { id: e.pointerId, event: snapshot(e), timer: 0 }
    pending.timer = window.setTimeout(giveTouchToTool, TOUCH_DELAY)
    return
  }
  // A second finger: pan and zoom instead, and undo whatever the first one started.
  touchPan = null
  if (pending) {
    window.clearTimeout(pending.timer)
    pending = null
  } else if (toolHasTouch) {
    tool.value.cancel()
    toolHasTouch = false
  }
  pinch = pinchState()
}

function onTouchMove(e: PointerEvent) {
  if (!touches.has(e.pointerId)) return
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pinch) {
    if (touches.size < 2) return
    const next = pinchState()
    viewTouched = true
    viewport.panBy(next.mid.x - pinch.mid.x, next.mid.y - pinch.mid.y)
    viewport.zoomAt(
      localPoint({ clientX: next.mid.x, clientY: next.mid.y }),
      next.distance / pinch.distance,
    )
    pinch = next
    return
  }
  if (ignoreTouches) return
  if (pending && pending.id === e.pointerId) {
    const moved = Math.hypot(e.clientX - pending.event.clientX, e.clientY - pending.event.clientY)
    if (moved < TOUCH_SLOP) return
    giveTouchToTool()
  }
  if (touchPan) {
    viewTouched = true
    touchPan.moved = true
    viewport.panBy(e.clientX - touchPan.x, e.clientY - touchPan.y)
    touchPan.x = e.clientX
    touchPan.y = e.clientY
    return
  }
  if (toolHasTouch) {
    const pe = toPlanEvent(snapshot(e))
    pointerPlan.value = pe.point
    tool.value.onPointerMove(pe)
  }
}

function onTouchUp(e: PointerEvent) {
  if (!touches.delete(e.pointerId)) return
  if (host.value?.hasPointerCapture(e.pointerId)) host.value.releasePointerCapture(e.pointerId)
  if (pinch) {
    if (touches.size < 2) {
      pinch = null
      ignoreTouches = touches.size > 0
    }
    return
  }
  if (ignoreTouches) {
    if (touches.size === 0) ignoreTouches = false
    return
  }
  const tapped = pending?.id === e.pointerId
  giveTouchToTool()
  if (touchPan) {
    // A tap: select what is there, or clear the selection on empty space.
    const { moved, start } = touchPan
    touchPan = null
    if (!moved) clickTool(start)
    return
  }
  if (!toolHasTouch) return
  toolHasTouch = false
  const pe = toPlanEvent(snapshot(e))
  tool.value.onPointerUp(pe)
  if (!tapped) return
  // Two quick taps in the same place: a double click (it ends a wall, closes an area).
  const now = performance.now()
  if (now - lastTap.time < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 24) {
    tool.value.onDoubleClick?.(pe)
    lastTap = { time: 0, x: 0, y: 0 }
  } else {
    lastTap = { time: now, x: e.clientX, y: e.clientY }
  }
}

function onPointerDown(e: PointerEvent) {
  lastPointerType = e.pointerType
  if (e.pointerType === 'touch') {
    onTouchDown(e)
    return
  }
  host.value?.focus()
  if (
    e.button === 1 ||
    (e.button === 0 && spaceDown.value) ||
    (e.button === 0 && compact.value && pansHere(e))
  ) {
    panning.value = { x: e.clientX, y: e.clientY }
    panMoved = false
    panStart = e.button === 0 && !spaceDown.value ? snapshot(e) : null
    host.value?.setPointerCapture(e.pointerId)
    e.preventDefault()
    return
  }
  host.value?.setPointerCapture(e.pointerId)
  tool.value.onPointerDown(toPlanEvent(e))
}

function onPointerMove(e: PointerEvent) {
  if (e.pointerType === 'touch') {
    onTouchMove(e)
    return
  }
  if (panning.value) {
    if (e.clientX !== panning.value.x || e.clientY !== panning.value.y) panMoved = true
    viewTouched = true
    viewport.panBy(e.clientX - panning.value.x, e.clientY - panning.value.y)
    panning.value = { x: e.clientX, y: e.clientY }
    return
  }
  const pe = toPlanEvent(e)
  pointerPlan.value = pe.point
  tool.value.onPointerMove(pe)
}

function onPointerUp(e: PointerEvent) {
  if (e.pointerType === 'touch') {
    onTouchUp(e)
    return
  }
  if (host.value?.hasPointerCapture(e.pointerId)) host.value.releasePointerCapture(e.pointerId)
  if (panning.value) {
    panning.value = null
    if (!panMoved && panStart) clickTool(panStart)
    panStart = null
    return
  }
  tool.value.onPointerUp(toPlanEvent(e))
}

function onPointerLeave() {
  ctx.selection.hover = null
  tool.value.onPointerLeave?.()
}

function onDoubleClick(e: MouseEvent) {
  // Double taps are handled with the touches, so they don't count twice.
  if (lastPointerType === 'touch') return
  tool.value.onDoubleClick?.(toPlanEvent(e))
}

function onWheel(e: WheelEvent) {
  e.preventDefault()
  viewTouched = true
  // Pinch-zoom on trackpads arrives as ctrl+wheel with small deltas.
  const factor = Math.pow(1.0015, -e.deltaY * (e.ctrlKey ? 4 : 1))
  viewport.zoomAt(localPoint(e), factor)
}

/** Fits the whole level in view, and the background picture if there is one. */
function fitToPlan() {
  const points = [
    ...Object.values(plan.level.nodes).map((n) => n.position),
    ...Object.values(plan.level.areas).flatMap((a) => a.points),
    ...Object.values(plan.below?.nodes ?? {}).map((n) => n.position),
  ]
  const bg = ctx.project.project.background
  if (bg) {
    const b = backgroundBounds(bg)
    points.push({ x: b.x, y: b.y }, { x: b.x + b.width, y: b.y + b.height })
  }
  if (points.length > 0) viewport.fit(points)
  viewTouched = false
}

function zoomBy(factor: number) {
  viewTouched = true
  viewport.zoomAt({ x: view.width / 2, y: view.height / 2 }, factor)
}

/** Gives the active tool the first chance to handle a key. Returns true if it did. */
function handleKey(e: KeyboardEvent): boolean {
  if (e.key === ' ') {
    spaceDown.value = e.type === 'keydown'
    return true
  }
  if (e.type !== 'keydown') return false
  return tool.value.onKeyDown?.(e) ?? false
}

watch(
  () => editor.fitRequest,
  () => fitToPlan(),
)

let resizeObserver: ResizeObserver | null = null
onMounted(() => {
  resizeObserver = new ResizeObserver(([entry]) => {
    if (!entry) return
    const first = view.width === 0
    view.width = entry.contentRect.width
    view.height = entry.contentRect.height
    // The pane changed size (a layout switch, a rotated phone): keep the house in view,
    // unless it was panned or zoomed by hand.
    if (first || !viewTouched) fitToPlan()
  })
  resizeObserver.observe(host.value!)
})
onBeforeUnmount(() => resizeObserver?.disconnect())

defineExpose({
  handleKey,
  fitToPlan,
  zoomBy,
  hint: computed(() => tool.value.hint.value),
  pointer: pointerPlan,
  zoom: computed(() => view.scale),
})
</script>

<template>
  <div
    ref="host"
    class="plan-editor"
    tabindex="0"
    :style="{ cursor }"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @dblclick="onDoubleClick"
    @wheel="onWheel"
    @contextmenu.prevent
    @pointerleave="onPointerLeave"
  >
    <svg class="canvas" :width="view.width" :height="view.height">
      <GridLayer :view="view" :grid-size="editor.snap.gridSize" />
      <g :transform="worldTransform">
        <AreasLayer />
        <RoomsLayer :px="px" :paint-view="editor.tool === 'paint'" />
        <LevelBelowLayer />
        <BackgroundLayer />
        <WallsLayer
          :px="px"
          :show-nodes="editor.tool === 'select'"
          :paint-view="editor.tool === 'paint'"
        />
        <StairsLayer :px="px" />
        <OpeningsLayer />
        <FurnitureLayer :px="px" />
        <DimensionsLayer v-if="editor.showDimensions" :px="px" />
        <OverlayLayer :overlay="tool.overlay.value" :px="px" />
      </g>
    </svg>
    <div
      v-if="Object.keys(plan.level.walls).length === 0 && !ctx.project.project.background"
      class="empty"
    >
      <strong>Start with the Room tool (R) or the Wall tool (W)</strong>
      <span>Drag to draw a room, or click corner by corner to draw walls.</span>
    </div>
    <IconButton
      v-if="compact && editor.tool === 'select'"
      class="fit"
      icon="fit"
      label="Fit the house in view"
      @pointerdown.stop
      @click="fitToPlan"
    />
  </div>
</template>

<style scoped>
.fit {
  position: absolute;
  right: 10px;
  bottom: 10px;
  width: 40px;
  height: 40px;
  border: 1px solid var(--border);
  background: var(--surface);
  box-shadow: var(--shadow-lg);
}
.plan-editor {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: var(--canvas);
  outline: none;
  touch-action: none;
  user-select: none;
}
.canvas {
  display: block;
  font-family: var(--font);
}
.empty {
  position: absolute;
  left: 50%;
  top: 40%;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: center;
  padding: 20px 28px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
  color: var(--text-muted);
  pointer-events: none;
  text-align: center;
}
.empty strong {
  color: var(--text);
}
</style>
