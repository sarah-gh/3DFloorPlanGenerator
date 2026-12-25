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
const painting = computed(() => editor.tool === 'paint')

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
  e.invalidate()
}

function applySelection() {
  const tags = selection.items.filter(
    (i): i is PickTag => i.kind === 'wall' || i.kind === 'opening' || i.kind === 'room',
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

watch(() => [project.project, plan.level], rebuild)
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

// Clicks select (or paint); drags only move the camera.
let downAt: { x: number; y: number } | null = null
function onPointerDown(e: PointerEvent) {
  downAt = { x: e.clientX, y: e.clientY }
}
function onPointerMove(e: PointerEvent) {
  if (!painting.value || e.buttons !== 0) return
  brush.hover(e.altKey ? null : paintTargetAt(e))
}
function onPointerUp(e: PointerEvent) {
  if (!downAt || e.button !== 0) return
  const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y)
  downAt = null
  if (moved > 4) return
  if (painting.value) {
    const t = paintTargetAt(e)
    if (t && e.altKey) brush.pick(t)
    else if (t) brush.apply(t)
    return
  }
  const hit = engine.value?.pick(e.clientX, e.clientY) ?? null
  if (hit) selection.select(hit, e.shiftKey)
  else if (!e.shiftKey) selection.clear()
}
function onPointerLeave() {
  if (painting.value) brush.leave()
}

onMounted(() => {
  try {
    const e = new ViewerEngine(host.value!)
    materials.anisotropy = Math.min(8, e.renderer.capabilities.getMaxAnisotropy())
    e.onCameraChange = () => {
      if (editor.wallDisplay === 'cutaway') applyDisplay()
    }
    engine.value = e
    rebuild()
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
      :class="{ painting }"
      @pointerdown="onPointerDown"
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
      <IconButton icon="house" label="3/4 view" @click="engine?.viewFrom('corner')" />
      <IconButton icon="grid" label="Top view" @click="engine?.viewFrom('top')" />
    </div>
    <p class="help">
      Drag to orbit · right-drag to pan · scroll to zoom ·
      {{ painting ? 'click to paint · Shift: whole room · Alt: pick up' : 'click to select' }}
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
.canvas.painting {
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
