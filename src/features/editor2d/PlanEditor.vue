<script setup lang="ts">
/**
 * The 2D plan editor: an SVG view of the active level with pan, zoom and the build tools.
 *
 * Pan: middle-drag, or hold Space and drag. Zoom: mouse wheel (around the pointer).
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Vec2 } from '@/core/model/types'
import { backgroundBounds } from '@/core/operations/background'
import { useEditorStore } from '@/stores/editor'
import { usePlanStore } from '@/stores/plan'
import { createViewport } from './viewport'
import { createToolContext } from './tools/context'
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

function localPoint(e: MouseEvent): Vec2 {
  const rect = host.value!.getBoundingClientRect()
  return { x: e.clientX - rect.left, y: e.clientY - rect.top }
}

function toPlanEvent(e: PointerEvent | MouseEvent): PlanPointerEvent {
  return {
    point: viewport.toPlan(localPoint(e)),
    button: e.button,
    shift: e.shiftKey,
    alt: e.altKey,
    ctrl: e.ctrlKey || e.metaKey,
  }
}

function onPointerDown(e: PointerEvent) {
  host.value?.focus()
  if (e.button === 1 || (e.button === 0 && spaceDown.value)) {
    panning.value = { x: e.clientX, y: e.clientY }
    host.value?.setPointerCapture(e.pointerId)
    e.preventDefault()
    return
  }
  host.value?.setPointerCapture(e.pointerId)
  tool.value.onPointerDown(toPlanEvent(e))
}

function onPointerMove(e: PointerEvent) {
  if (panning.value) {
    viewport.panBy(e.clientX - panning.value.x, e.clientY - panning.value.y)
    panning.value = { x: e.clientX, y: e.clientY }
    return
  }
  const pe = toPlanEvent(e)
  pointerPlan.value = pe.point
  tool.value.onPointerMove(pe)
}

function onPointerUp(e: PointerEvent) {
  if (host.value?.hasPointerCapture(e.pointerId)) host.value.releasePointerCapture(e.pointerId)
  if (panning.value) {
    panning.value = null
    return
  }
  tool.value.onPointerUp(toPlanEvent(e))
}

function onPointerLeave() {
  ctx.selection.hover = null
  tool.value.onPointerLeave?.()
}

function onDoubleClick(e: MouseEvent) {
  tool.value.onDoubleClick?.(toPlanEvent(e))
}

function onWheel(e: WheelEvent) {
  e.preventDefault()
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
}

function zoomBy(factor: number) {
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
    if (first) fitToPlan()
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
  </div>
</template>

<style scoped>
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
