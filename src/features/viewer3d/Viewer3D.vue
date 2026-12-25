<script setup lang="ts">
/**
 * The 3D view of the active level. Rebuilds the model when the plan changes, cuts walls
 * away as the camera moves, and shares the selection with the 2D editor.
 */
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { WallDisplay } from '@/stores/editor'
import { useEditorStore } from '@/stores/editor'
import { usePlanStore } from '@/stores/plan'
import { useProjectStore } from '@/stores/project'
import { useSelectionStore } from '@/stores/selection'
import IconButton from '@/ui/IconButton.vue'
import SegmentedControl from '@/ui/SegmentedControl.vue'
import { roomKeyOf, type PaintTarget } from '@/core/operations/paint'
import { usePaintStore } from '@/stores/paint'
import { useFurnitureStore } from '@/stores/furniture'
import { getFurniture } from '@/core/furniture/catalog'
import { snapFurniture } from '@/core/furniture/placement'
import { defaultElevation } from '@/core/operations/furniture'
import { sub } from '@/core/geometry/vec2'
import type { Id, Vec2 } from '@/core/model/types'
import { buildHouse, type PickTag } from './build/buildHouse'
import { WALL_SLOTS } from './build/wallGeometry'
import { ROOF_SLOTS } from './build/roofMesh'
import { MaterialLibrary } from './build/materials'
import { ViewerEngine } from './engine/ViewerEngine'
import { applyWallDisplay } from './engine/wallDisplay'

const project = useProjectStore()
const editor = useEditorStore()
const plan = usePlanStore()
const selection = useSelectionStore()
const brush = usePaintStore()
const hand = useFurnitureStore()
const painting = computed(() => editor.tool === 'paint')
const placing = computed(() => editor.tool === 'furniture')

const host = ref<HTMLDivElement | null>(null)
const engine = shallowRef<ViewerEngine | null>(null)
const materials = new MaterialLibrary()
materials.onTextureLoad = () => engine.value?.invalidate()
const failed = ref(false)

const displayOptions: { value: WallDisplay; label: string }[] = [
  { value: 'up', label: 'Walls up' },
  { value: 'cutaway', label: 'Cutaway' },
  { value: 'down', label: 'Walls down' },
]

function applyDisplay() {
  const e = engine.value
  const model = e?.currentModel
  if (!e || !model) return
  applyWallDisplay(model, {
    mode: editor.wallDisplay,
    showRoof: editor.showRoof,
    camera: e.cameraPlan,
  })
  applyFurnitureDisplay()
  e.invalidate()
}

/** The wall a wall item (a picture, a mirror) hangs on, or null for other items. */
function wallOf(id: Id): Id | null {
  const item = plan.level.furniture[id]
  if (!item || getFurniture(item.catalogId)?.placement !== 'wall') return null
  return snapFurniture(plan.level, item.catalogId, item.position, item.rotation, {
    tolerance: 5,
    grid: null,
  }).wallId
}

/** Wall items disappear with their wall when it is cut down. */
function applyFurnitureDisplay() {
  const e = engine.value
  const model = e?.currentModel
  if (!e || !model) return
  const shown = new Map(model.walls.map((w) => [w.wallId, w.full.visible]))
  e.furniture.applyDisplay((wallId) => shown.get(wallId) ?? true, wallOf)
}

function syncFurniture() {
  const e = engine.value
  if (!e) return
  e.furniture.sync(Object.values(plan.level.furniture))
  applyFurnitureDisplay()
  e.refreshHighlight()
}

function showGhost() {
  const g = hand.ghost
  engine.value?.furniture.setGhost(
    g ? { ...g, elevation: defaultElevation(g.catalogId, plan.level.wallHeight) } : null,
  )
}

function applySelection() {
  const tags = selection.items.filter(
    (i): i is PickTag =>
      i.kind === 'wall' || i.kind === 'opening' || i.kind === 'room' || i.kind === 'furniture',
  )
  engine.value?.highlight(tags)
}

let rebuildQueued = false
/** Frame the camera when another project opens, or when the first walls appear. */
let framedFor: { projectId: string; hadWalls: boolean } | null = null
function rebuild() {
  if (rebuildQueued) return
  rebuildQueued = true
  requestAnimationFrame(() => {
    rebuildQueued = false
    const e = engine.value
    if (!e) return
    const hasWalls = Object.keys(plan.level.walls).length > 0
    const frame =
      !framedFor || framedFor.projectId !== project.project.id || (!framedFor.hadWalls && hasWalls)
    framedFor = { projectId: project.project.id, hadWalls: hasWalls }
    e.setModel(
      buildHouse({
        project: project.project,
        level: plan.level,
        rooms: plan.rooms,
        outlines: plan.outlines,
        sides: plan.sides,
        materials,
      }),
      frame,
    )
    applyDisplay()
    applySelection()
  })
}

// Furniture is left out: it has its own layer and does not need the house rebuilt.
watch(() => {
  const lv = plan.level
  return [
    project.project.id,
    project.project.settings,
    lv.nodes,
    lv.walls,
    lv.openings,
    lv.rooms,
    lv.roofs,
    lv.wallHeight,
  ]
}, rebuild)
watch(() => plan.level.furniture, syncFurniture)
watch(() => hand.ghost, showGhost)
watch(() => [editor.wallDisplay, editor.showRoof], applyDisplay)
watch(() => selection.items, applySelection, { deep: true })

/** The paintable surface under a screen point. Shift widens a wall face to its room. */
function paintTargetAt(e: PointerEvent): PaintTarget | null {
  const hit = engine.value?.surfaceAt(e.clientX, e.clientY)
  if (!hit?.surface) return null
  const id = hit.pick?.id
  switch (hit.surface) {
    case 'wall': {
      if (!id || (hit.slot !== WALL_SLOTS.left && hit.slot !== WALL_SLOTS.right)) return null
      const side = hit.slot === WALL_SLOTS.left ? 'left' : 'right'
      if (!e.shiftKey) return { kind: 'wall-face', wallId: id, side }
      return { kind: 'room-walls', roomKey: roomKeyOf(plan, plan.sides.get(id)?.[side] ?? null) }
    }
    case 'floor':
    case 'ceiling': {
      const room = plan.rooms.find((r) => r.id === id)
      return room ? { kind: hit.surface, roomKey: room.key } : null
    }
    case 'roof':
      return hit.slot === ROOF_SLOTS.surface ? { kind: 'roof' } : null
  }
}

// Clicks select (or paint, or place furniture); drags move the camera, or the furniture
// under the pointer.
let downAt: { x: number; y: number } | null = null
/** A furniture drag: started on pointer down over an item, live once the pointer moves. */
let furnitureDrag: { id: Id; from: Vec2; live: boolean } | null = null

function onPointerDownCapture(e: PointerEvent) {
  downAt = { x: e.clientX, y: e.clientY }
  const en = engine.value
  if (!en || e.button !== 0 || painting.value || placing.value) return
  const hit = en.pick(e.clientX, e.clientY)
  const from = en.floorPoint(e.clientX, e.clientY)
  if (hit?.kind !== 'furniture' || !from) return
  // Keep the camera still while dragging furniture.
  en.controls.enabled = false
  if (!selection.isSelected('furniture', hit.id)) selection.select(hit, e.shiftKey)
  furnitureDrag = { id: hit.id, from, live: false }
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  const en = engine.value
  if (furnitureDrag && downAt && en) {
    if (!furnitureDrag.live) {
      if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 4) return
      furnitureDrag.live = true
      hand.startMove(furnitureDrag.id)
    }
    const p = en.floorPoint(e.clientX, e.clientY)
    if (p) hand.moveBy(sub(p, furnitureDrag.from), e.altKey)
    return
  }
  if (e.buttons !== 0) return
  if (painting.value) brush.hover(e.altKey ? null : paintTargetAt(e))
  else if (placing.value) hand.hover(en?.floorPoint(e.clientX, e.clientY) ?? null, e.altKey)
}

function endFurnitureDrag(commit: boolean) {
  if (!furnitureDrag) return
  if (furnitureDrag.live) hand.endMove(commit)
  furnitureDrag = null
  if (engine.value) engine.value.controls.enabled = true
}

function onPointerUp(e: PointerEvent) {
  const wasDragging = furnitureDrag?.live ?? false
  endFurnitureDrag(true)
  if (!downAt || e.button !== 0) return
  const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y)
  downAt = null
  if (moved > 4 || wasDragging) return
  if (painting.value) {
    const t = paintTargetAt(e)
    if (t && e.altKey) brush.pick(t)
    else if (t) brush.apply(t)
    return
  }
  if (placing.value) {
    hand.hover(engine.value?.floorPoint(e.clientX, e.clientY) ?? null, e.altKey)
    hand.place(e.shiftKey)
    return
  }
  const hit = engine.value?.pick(e.clientX, e.clientY) ?? null
  if (hit) selection.select(hit, e.shiftKey)
  else if (!e.shiftKey) selection.clear()
}
function onPointerLeave() {
  if (painting.value) brush.leave()
  if (placing.value) hand.leave()
}

// A drag cancelled elsewhere (Escape) leaves no state behind here.
watch(
  () => hand.moving,
  (m) => {
    if (!m && furnitureDrag?.live) endFurnitureDrag(false)
  },
)

onMounted(() => {
  try {
    const e = new ViewerEngine(host.value!)
    materials.anisotropy = Math.min(8, e.renderer.capabilities.getMaxAnisotropy())
    e.onCameraChange = () => {
      if (editor.wallDisplay === 'cutaway') applyDisplay()
    }
    engine.value = e
    rebuild()
    syncFurniture()
  } catch (error) {
    console.error(error)
    failed.value = true
  }
})

onBeforeUnmount(() => {
  engine.value?.dispose()
  materials.dispose()
})

defineExpose({ fit: () => engine.value?.viewFrom('corner') })
</script>

<template>
  <div class="viewer">
    <div
      ref="host"
      class="canvas"
      :class="{ painting, placing }"
      @pointerdown.capture="onPointerDownCapture"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointerleave="onPointerLeave"
    />
    <div v-if="failed" class="failed">
      3D view is not available: this browser could not start WebGL.
    </div>
    <div class="toolbar">
      <SegmentedControl
        :value="editor.wallDisplay"
        :options="displayOptions"
        @change="(v) => (editor.wallDisplay = v)"
      />
      <label class="toggle" :class="{ disabled: editor.wallDisplay !== 'up' }">
        <input
          type="checkbox"
          :checked="editor.showRoof"
          :disabled="editor.wallDisplay !== 'up'"
          @change="editor.showRoof = ($event.target as HTMLInputElement).checked"
        />
        Roof
      </label>
      <span class="divider" />
      <IconButton
        icon="brush"
        label="Paint (P)"
        :active="painting"
        @click="editor.tool = painting ? 'select' : 'paint'"
      />
      <IconButton
        icon="sofa"
        label="Furniture (B)"
        :active="placing"
        @click="editor.tool = placing ? 'select' : 'furniture'"
      />
      <IconButton icon="house" label="3/4 view" @click="engine?.viewFrom('corner')" />
      <IconButton icon="grid" label="Top view" @click="engine?.viewFrom('top')" />
    </div>
    <p class="help">
      Drag to orbit · right-drag to pan · scroll to zoom ·
      {{
        painting
          ? 'click to paint · Shift: whole room · Alt: pick up'
          : placing
            ? 'click to place · R: rotate · Shift-click: place another'
            : 'click to select · drag furniture to move it'
      }}
    </p>
  </div>
</template>

<style scoped>
.viewer {
  position: relative;
  width: 100%;
  height: 100%;
  background: #dde6ee;
}
.canvas {
  position: absolute;
  inset: 0;
}
.canvas.painting,
.canvas.placing {
  cursor: crosshair;
}
.canvas :deep(canvas) {
  display: block;
  width: 100%;
  height: 100%;
}
.toolbar {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 8px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
  white-space: nowrap;
}
.toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 4px;
  color: var(--text);
  cursor: pointer;
}
.toggle.disabled {
  color: var(--text-faint);
  cursor: default;
}
.divider {
  width: 1px;
  height: 20px;
  background: var(--border);
}
.help {
  position: absolute;
  left: 12px;
  bottom: 8px;
  margin: 0;
  color: #5d6873;
  font-size: 12px;
  pointer-events: none;
}
.failed {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: var(--text-muted);
}
</style>
