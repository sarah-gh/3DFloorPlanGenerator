<script setup lang="ts">
/**
 * The 3D view of the active level. Rebuilds the model when the plan changes, cuts walls
 * away as the camera moves, and shares the selection with the 2D editor.
 */
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { WallDisplay } from '@/stores/editor'
import { useEditorStore } from '@/stores/editor'
import { usePlanStore } from '@/stores/plan'
import { useProjectStore } from '@/stores/project'
import { useSelectionStore } from '@/stores/selection'
import IconButton from '@/ui/IconButton.vue'
import SegmentedControl from '@/ui/SegmentedControl.vue'
import { buildHouse, type PickTag } from './build/buildHouse'
import { MaterialLibrary } from './build/materials'
import { ViewerEngine } from './engine/ViewerEngine'
import { applyWallDisplay } from './engine/wallDisplay'

const project = useProjectStore()
const editor = useEditorStore()
const plan = usePlanStore()
const selection = useSelectionStore()

const host = ref<HTMLDivElement | null>(null)
const engine = shallowRef<ViewerEngine | null>(null)
const materials = new MaterialLibrary()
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

// Clicks select; drags only move the camera.
let downAt: { x: number; y: number } | null = null
function onPointerDown(e: PointerEvent) {
  downAt = { x: e.clientX, y: e.clientY }
}
function onPointerUp(e: PointerEvent) {
  if (!downAt || e.button !== 0) return
  const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y)
  downAt = null
  if (moved > 4) return
  const hit = engine.value?.pick(e.clientX, e.clientY) ?? null
  if (hit) selection.select(hit, e.shiftKey)
  else if (!e.shiftKey) selection.clear()
}

onMounted(() => {
  try {
    const e = new ViewerEngine(host.value!)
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
    <div ref="host" class="canvas" @pointerdown="onPointerDown" @pointerup="onPointerUp" />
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
      <IconButton icon="house" label="3/4 view" @click="engine?.viewFrom('corner')" />
      <IconButton icon="grid" label="Top view" @click="engine?.viewFrom('top')" />
    </div>
    <p class="help">Drag to orbit · right-drag to pan · scroll to zoom · click to select</p>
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
