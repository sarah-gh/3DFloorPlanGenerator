<script setup lang="ts">
import { useCompactLayout } from '@/ui/useMediaQuery'
/**
 * The 3D view: the active level and the floors under it. Rebuilds the model when the plan
 * changes, cuts walls away as the camera moves, and shares the selection with the 2D editor.
 * Only the active level can be picked, painted or furnished.
 */
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { WallDisplay } from '@/stores/editor'
import { useEditorStore } from '@/stores/editor'
import { usePlanStore } from '@/stores/plan'
import { useProjectStore } from '@/stores/project'
import { useSelectionStore } from '@/stores/selection'
import IconButton from '@/ui/IconButton.vue'
import { daylight } from '@/core/lighting/daylight'
import TimeOfDayControl from './TimeOfDayControl.vue'
import { activeViewer } from './viewerRegistry'
import AppButton from '@/ui/AppButton.vue'
import { Vector3 } from 'three'
import { area, centroid, containsPoint } from '@/core/geometry/polygon'
import { interiorPoint } from '@/core/plan/rooms'
import { WALK_KEYS } from '@/features/workspace/useShortcuts'
import SegmentedControl, { type SegmentedOption } from '@/ui/SegmentedControl.vue'
import { roomKeyOf, type PaintTarget } from '@/core/operations/paint'
import { setAutoRoofKind } from '@/core/operations/roofs'
import { usePaintStore } from '@/stores/paint'
import { useFurnitureStore } from '@/stores/furniture'
import { getFurniture } from '@/core/furniture/catalog'
import { snapFurniture } from '@/core/furniture/placement'
import { isStackable, ridersOf } from '@/core/furniture/stacking'
import { sub } from '@/core/geometry/vec2'
import type { Id, Vec2 } from '@/core/model/types'
import { buildHouse, type PickTag } from './build/buildHouse'
import { WALL_SLOTS } from './build/wallGeometry'
import { ROOF_SLOTS } from './build/roofMesh'
import { STAIR_SLOTS } from './build/stairMesh'
import { MaterialLibrary } from './build/materials'
import { ViewerEngine } from './engine/ViewerEngine'
import { applyWallDisplay } from './engine/wallDisplay'

const project = useProjectStore()
const editor = useEditorStore()
const plan = usePlanStore()

/** The roof sits on the top level, so that is where the toolbar looks for it and adds it. */
/** Phones: touch wording, and the hint moves up clear of the floor switcher. */
const compact = useCompactLayout()
const roofLevelId = computed(() => project.project.levelOrder.at(-1)!)
const hasRoof = computed(
  () => Object.keys(project.project.levels[roofLevelId.value]?.roofs ?? {}).length > 0,
)
/** Upper floors hide while a lower one is being edited, the roof with them. */
const onRoofLevel = computed(() => editor.activeLevelId === roofLevelId.value)
const roofShown = computed(
  () => editor.showRoof && editor.wallDisplay === 'up' && onRoofLevel.value,
)
const roofHint = computed(() => {
  if (roofShown.value) return undefined
  if (!onRoofLevel.value) {
    const top = project.project.levels[roofLevelId.value]?.name ?? 'the top floor'
    return `The roof sits on ${top}, which is hidden from this floor. Click to go up and show it.`
  }
  if (editor.wallDisplay !== 'up')
    return 'The roof is hidden while walls are cut away. Click to stand the walls up and show it.'
  return undefined
})
/** Shows the roof with whatever that takes: the walls up, and the floor it sits on. */
function toggleRoof() {
  if (roofShown.value) {
    editor.showRoof = false
    return
  }
  editor.showRoof = true
  editor.wallDisplay = 'up'
  editor.activeLevelId = roofLevelId.value
}
function addRoof() {
  project.changeLevel('Add roof', roofLevelId.value, (lv) => setAutoRoofKind(lv, 'gable'))
  editor.showRoof = true
  editor.wallDisplay = 'up'
  editor.activeLevelId = roofLevelId.value
}
const selection = useSelectionStore()
const brush = usePaintStore()
const hand = useFurnitureStore()
const painting = computed(() => editor.tool === 'paint')
const walking = computed(() => editor.cameraMode === 'walk')
const isEmpty = computed(() =>
  visibleLevels().every(
    (lv) => Object.keys(lv.walls).length === 0 && Object.keys(lv.areas).length === 0,
  ),
)
const placing = computed(() => editor.tool === 'furniture')

const host = ref<HTMLDivElement | null>(null)
const engine = shallowRef<ViewerEngine | null>(null)
const materials = new MaterialLibrary()
materials.onTextureLoad = () => engine.value?.invalidate()
const failed = ref(false)

const displayOptions: SegmentedOption<WallDisplay>[] = [
  { value: 'up', label: 'Walls up', icon: 'wallsUp', hint: 'All walls at full height' },
  {
    value: 'cutaway',
    label: 'Cutaway',
    icon: 'cutaway',
    hint: 'Lower the walls between the camera and the rooms',
  },
  { value: 'down', label: 'Walls down', icon: 'wallsDown', hint: 'Lower every wall' },
]

function applyDisplay() {
  const e = engine.value
  const model = e?.currentModel
  if (!e || !model) return
  // Walking inside, every wall stands and the ceilings close the rooms.
  applyWallDisplay(model, {
    mode: walking.value ? 'up' : editor.wallDisplay,
    showRoof: walking.value || editor.showRoof,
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

/** The active level and the levels under it, bottom first. */
function visibleLevels() {
  const p = project.project
  const order = p.levelOrder
  return order.slice(0, order.indexOf(editor.activeLevelId) + 1).map((id) => p.levels[id]!)
}

function syncFurniture() {
  const e = engine.value
  if (!e) return
  const floorOf = new Map<Id, number>()
  // The active level first: its lamps get real light before those of the floors below.
  const items = [...visibleLevels()].reverse().flatMap((level) => {
    const list = Object.values(level.furniture)
    for (const item of list) floorOf.set(item.id, level.elevation)
    return list
  })
  e.furniture.sync(items, (item) => floorOf.get(item.id) ?? 0)
  applyFurnitureDisplay()
  e.refreshHighlight()
}

function showGhost() {
  const g = hand.ghost
  engine.value?.furniture.setGhost(
    g ? { ...g, elevation: plan.level.elevation + g.elevation } : null,
  )
}

function applySelection() {
  const tags = selection.items.filter(
    (i): i is PickTag =>
      i.kind === 'wall' ||
      i.kind === 'opening' ||
      i.kind === 'room' ||
      i.kind === 'furniture' ||
      i.kind === 'stair' ||
      i.kind === 'area',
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
        activeLevelId: editor.activeLevelId,
        active: { rooms: plan.rooms, outlines: plan.outlines, sides: plan.sides },
        materials,
      }),
      frame,
    )
    applyDisplay()
    applySelection()
  })
}

// Furniture is left out: it has its own layer and does not need the house rebuilt.
watch(
  () => [
    project.project.id,
    project.project.settings,
    editor.activeLevelId,
    ...visibleLevels().flatMap((lv) => [
      lv.nodes,
      lv.walls,
      lv.openings,
      lv.rooms,
      lv.roofs,
      lv.stairs,
      lv.areas,
      lv.wallHeight,
      lv.elevation,
    ]),
    // Stairs climb to the floor above, so its height matters too.
    project.project.levelOrder,
  ],
  rebuild,
)
watch(
  () => [editor.activeLevelId, ...visibleLevels().map((lv) => [lv.furniture, lv.elevation])],
  syncFurniture,
)
watch(() => hand.ghost, showGhost)
watch(() => [editor.wallDisplay, editor.showRoof], applyDisplay)
watch(
  () => [engine.value, editor.timeOfDay] as const,
  ([e, hour]) => e?.setDaylight(daylight(hour)),
  { immediate: true },
)

/**
 * Where walking starts: in the selected room, the room in view, or the biggest room; a step
 * back from its middle, facing its farthest corner, so most of the room is in view.
 */
function walkStart(): { at: Vec2; facing?: Vec2 } {
  const rooms = plan.rooms
  const selected = selection.items.find((i) => i.kind === 'room')
  const target = engine.value?.controls.getTarget(new Vector3())
  const inView = target
    ? rooms.find((r) => containsPoint(r.face.polygon, { x: target.x * 100, y: target.z * 100 }))
    : undefined
  const biggest = [...rooms].sort((a, b) => area(b.face.polygon) - area(a.face.polygon))[0]
  const room = rooms.find((r) => r.id === selected?.id) ?? inView ?? biggest
  if (!room) return { at: engine.value?.currentModel?.center ?? { x: 0, y: 0 } }
  const polygon = room.face.polygon
  const middle = centroid(polygon)
  const center = containsPoint(polygon, middle) ? middle : interiorPoint(polygon)
  const corner = polygon.reduce((far, p) =>
    Math.hypot(p.x - center.x, p.y - center.y) > Math.hypot(far.x - center.x, far.y - center.y)
      ? p
      : far,
  )
  const reach = Math.hypot(corner.x - center.x, corner.y - center.y)
  if (reach < 1) return { at: center }
  const facing = { x: (corner.x - center.x) / reach, y: (corner.y - center.y) / reach }
  const back = Math.min(100, reach * 0.35)
  const at = { x: center.x - facing.x * back, y: center.y - facing.y * back }
  return { at: containsPoint(polygon, at) ? at : center, facing }
}

function setCameraMode() {
  const e = engine.value
  if (!e) return
  if (walking.value && !e.walking) {
    const start = walkStart()
    e.startWalk(start.at, plan.level.elevation, start.facing)
  } else if (!walking.value && e.walking) e.stopWalk()
  applyDisplay()
}
watch(walking, setCameraMode)
watch(
  () => plan.level.elevation,
  (h) => engine.value?.setWalkFloor(h),
)

/** Leaves walk mode for one of the orbit views. */
function view(which: 'corner' | 'top') {
  if (walking.value) editor.cameraMode = 'orbit'
  engine.value?.viewFrom(which)
}

const isTyping = (e: KeyboardEvent) => {
  const el = e.target as HTMLElement | null
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')
}
function onWalkKey(e: KeyboardEvent) {
  if (!walking.value || isTyping(e) || e.ctrlKey || e.metaKey) return
  const key = e.key.toLowerCase()
  if (!WALK_KEYS.has(key)) return
  e.preventDefault()
  engine.value?.walkKey(key, e.type === 'keydown')
}
function onDoubleClick(e: MouseEvent) {
  if (!walking.value) return
  const p = floorAt(e)
  if (p) engine.value?.walkTo(p)
}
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
    case 'stair':
      return id && hit.slot === STAIR_SLOTS.steps ? { kind: 'stair', stairId: id } : null
    case 'ground':
      return id ? { kind: 'area', areaId: id } : null
  }
}

// Clicks select (or paint, or place furniture); drags move the camera, or the furniture
// under the pointer.
let downAt: { x: number; y: number } | null = null

/** The point on the active level's floor under the pointer. */
const floorAt = (e: { clientX: number; clientY: number }) =>
  engine.value?.floorPoint(e.clientX, e.clientY, plan.level.elevation) ?? null
/**
 * Where an item would go under the pointer: small things (a vase) go where the pointer meets
 * a table top; everything else on the floor. `ignore` are the items being moved.
 */
function spotFor(e: { clientX: number; clientY: number }, catalogId: string, ignore: Set<Id>) {
  const en = engine.value
  if (en && isStackable(catalogId)) {
    const level = plan.level
    const hit = en.furnitureAt(
      e.clientX,
      e.clientY,
      (id) => !ignore.has(id) && id in level.furniture,
    )
    if (hit && getFurniture(level.furniture[hit.id]!.catalogId)?.surface) return hit.point
  }
  return floorAt(e)
}
/** Furniture of other levels is in the scene too, but only the active level's can be picked. */
const onActiveLevel = (tag: PickTag) => tag.kind !== 'furniture' || tag.id in plan.level.furniture
/** A furniture drag: started on pointer down over an item, live once the pointer moves. */
let furnitureDrag: {
  id: Id
  catalogId: string
  ignore: Set<Id>
  from: Vec2
  live: boolean
} | null = null

const handSpot = (e: PointerEvent) =>
  hand.catalogId ? spotFor(e, hand.catalogId, new Set()) : floorAt(e)

function onPointerDownCapture(e: PointerEvent) {
  downAt = { x: e.clientX, y: e.clientY }
  const en = engine.value
  if (!en || e.button !== 0 || painting.value || placing.value) return
  const hit = en.pick(e.clientX, e.clientY, onActiveLevel)
  const item = hit?.kind === 'furniture' ? plan.level.furniture[hit.id] : undefined
  if (!hit || !item) return
  const ignore = new Set([hit.id, ...ridersOf(plan.level, hit.id)])
  const from = spotFor(e, item.catalogId, ignore)
  if (!from) return
  // Keep the camera still while dragging furniture.
  en.controls.enabled = false
  if (!selection.isSelected('furniture', hit.id)) selection.select(hit, e.shiftKey)
  furnitureDrag = { id: hit.id, catalogId: item.catalogId, ignore, from, live: false }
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
    const p = spotFor(e, furnitureDrag.catalogId, furnitureDrag.ignore)
    if (p) hand.moveBy(sub(p, furnitureDrag.from), e.altKey)
    return
  }
  if (e.buttons !== 0) return
  if (painting.value) brush.hover(e.altKey ? null : paintTargetAt(e))
  else if (placing.value) hand.hover(handSpot(e), e.altKey)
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
    hand.hover(handSpot(e), e.altKey)
    hand.place(e.shiftKey)
    return
  }
  const hit = engine.value?.pick(e.clientX, e.clientY, onActiveLevel) ?? null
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
    activeViewer.value = { capture }
    // The view may come back (after plan-only layout) while walking.
    requestAnimationFrame(setCameraMode)
  } catch (error) {
    console.error(error)
    failed.value = true
  }
})

onMounted(() => {
  window.addEventListener('keydown', onWalkKey)
  window.addEventListener('keyup', onWalkKey)
})
/** Waits until the house is built and its textures and furniture have loaded. */
async function settled(timeout = 15000) {
  const e = engine.value
  if (!e) throw new Error('The 3D view is not ready')
  const frame = () => new Promise((r) => requestAnimationFrame(r))
  const start = performance.now()
  // A first frame lets a queued rebuild start its loads.
  await frame()
  while (rebuildQueued || materials.loading > 0 || e.furniture.loading > 0) {
    if (performance.now() - start > timeout) break
    await frame()
  }
  await frame()
  await frame()
}

async function capture(): Promise<string> {
  await settled()
  return engine.value!.capture(2)
}

onBeforeUnmount(() => {
  if (activeViewer.value?.capture === capture) activeViewer.value = null
  window.removeEventListener('keydown', onWalkKey)
  window.removeEventListener('keyup', onWalkKey)
  engine.value?.dispose()
  materials.dispose()
})

defineExpose({ fit: () => view('corner') })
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
      @dblclick="onDoubleClick"
    />
    <div v-if="!failed && isEmpty" class="empty">
      <strong>Nothing to show yet</strong>
      <span>Draw a room in the plan (R) or open the sample house, and it appears here in 3D.</span>
    </div>
    <div v-if="failed" class="failed">
      3D view is not available: this browser could not start WebGL.
    </div>
    <div class="toolbar">
      <template v-if="!walking">
        <SegmentedControl
          :value="editor.wallDisplay"
          :options="displayOptions"
          @change="(v) => (editor.wallDisplay = v)"
        />
        <IconButton
          v-if="!hasRoof"
          icon="roof"
          label="Add a roof"
          hint="This house has no roof. Adds a gable roof; change its shape in the Roof section on the right."
          :disabled="walking"
          @click="addRoof"
        />
        <IconButton
          v-else
          icon="roof"
          :label="roofShown ? 'Hide the roof' : 'Show the roof'"
          :hint="roofHint"
          :active="roofShown"
          @click="toggleRoof"
        />
      </template>
      <AppButton
        v-else
        icon="exit"
        label="Leave walk mode (Esc)"
        @click="editor.cameraMode = 'orbit'"
      />
      <span class="divider" />
      <IconButton
        icon="brush"
        label="Paint"
        shortcut="P"
        hint="Click a surface to paint it"
        :active="painting"
        @click="editor.tool = painting ? 'select' : 'paint'"
      />
      <IconButton
        icon="sofa"
        label="Furniture"
        shortcut="B"
        hint="Pick from the catalog and place it"
        :active="placing"
        @click="editor.tool = placing ? 'select' : 'furniture'"
      />
      <span class="divider" />
      <IconButton
        icon="walk"
        label="Walk inside"
        hint="See the house at eye height, as if you were in it"
        shortcut="K"
        :active="walking"
        @click="editor.cameraMode = walking ? 'orbit' : 'walk'"
      />
      <IconButton
        icon="house"
        label="3/4 view"
        hint="Frame the whole house from a corner"
        @click="view('corner')"
      />
      <IconButton icon="grid" label="Top view" hint="Look straight down" @click="view('top')" />
      <span class="divider" />
      <TimeOfDayControl />
    </div>
    <p v-if="walking" class="help">
      W A S D or arrow keys to walk · Shift to run · drag to look around · double-click the floor to
      go there · scroll to zoom ·
      {{
        painting
          ? 'click to paint'
          : placing
            ? 'click to place · R: rotate'
            : 'click to select · drag furniture to move it'
      }}
    </p>
    <p v-else-if="compact" class="help compact">
      One finger to orbit · two to pan and zoom ·
      {{ painting ? 'tap to paint' : placing ? 'tap to place' : 'tap to select' }}
    </p>
    <p v-else class="help">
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
.empty {
  position: absolute;
  top: 50%;
  left: 50%;
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 300px;
  padding: 14px 18px;
  border-radius: 10px;
  background: rgb(255 255 255 / 0.92);
  box-shadow: 0 6px 20px rgb(0 0 0 / 0.1);
  text-align: center;
  transform: translate(-50%, -50%);
  pointer-events: none;
}
.empty span {
  color: var(--text-muted);
}
.viewer {
  container: viewer / inline-size;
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
  /* Centered, and kept inside the pane: on a very narrow pane it wraps. */
  position: absolute;
  top: 12px;
  left: 12px;
  right: 12px;
  width: fit-content;
  max-width: calc(100% - 24px);
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 4px;
  padding: 4px 6px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
  white-space: nowrap;
  z-index: 2;
}
.divider {
  width: 1px;
  height: 20px;
  margin: 0 4px;
  background: var(--border);
}
.help.compact {
  top: 76px;
  bottom: auto;
  left: 50%;
  width: max-content;
  max-width: calc(100% - 24px);
  padding: 3px 10px;
  border-radius: 999px;
  background: rgb(255 255 255 / 80%);
  transform: translateX(-50%);
  text-align: center;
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
/* In a narrow pane the wall display options show their icons only. */
@container viewer (max-width: 760px) {
  .toolbar :deep(.segmented .label) {
    display: none;
  }
  .toolbar :deep(.segmented button) {
    padding: 0 7px;
  }
}
/* Narrower still: tighter spacing, so it stays on one row as long as it can. */
@container viewer (max-width: 440px) {
  .toolbar {
    gap: 0;
    padding: 4px;
  }
  .divider {
    margin: 0 3px;
  }
  .toolbar :deep(.icon-button) {
    min-width: 30px;
    padding: 0 6px;
  }
  .toolbar :deep(.segmented button) {
    padding: 0 6px;
  }
}
</style>
