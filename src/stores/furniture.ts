import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { getFurniture, type FurnitureCategory } from '@/core/furniture/catalog'
import {
  blockedByWall,
  normalizeAngle,
  planFurnitureMove,
  rotate as rotateVec,
  snapFurniture,
  type FurniturePose,
} from '@/core/furniture/placement'
import {
  addFurniture,
  defaultElevation,
  duplicateFurniture,
  updateFurniture,
} from '@/core/operations/furniture'
import { carryRiders, isStackable, ridersOf, surfaceUnder } from '@/core/furniture/stacking'
import { add, sub } from '@/core/geometry/vec2'
import { updateStair } from '@/core/operations/stairs'
import type { Id, Vec2 } from '@/core/model/types'
import { showToast } from '@/ui/toast'
import { useEditorStore } from './editor'
import { usePlanStore } from './plan'
import { useProjectStore } from './project'
import { useSelectionStore } from './selection'

const KEEP_KEY = 'house-designer:keep-placing'
function readKeep(): boolean {
  try {
    return localStorage.getItem(KEEP_KEY) === '1'
  } catch {
    return false
  }
}

/** How far (cm) from a wall an item's back still snaps against it. */
export const WALL_SNAP = 25

/** Where the item in hand would go. Not part of the project until it is placed. */
export interface FurnitureGhost {
  catalogId: string
  position: Vec2
  rotation: number
  /** Height of its base above the floor: on a table top for small things. */
  elevation: number
  /** The item whose top it stands on. */
  onItemId: Id | null
  blocked: boolean
}

/**
 * Furniture placement: the catalog item in hand and its ghost under the pointer. Both the
 * 2D furniture tool and the 3D view call `hover` and `place`. Also rotating and duplicating
 * the selected items.
 */
export const useFurnitureStore = defineStore('furniture', () => {
  const project = useProjectStore()
  const editor = useEditorStore()
  const plan = usePlanStore()
  const selection = useSelectionStore()

  /** The catalog item in hand, if any. */
  const catalogId = ref<string | null>(null)
  /** Rotation of the item in hand, when it is not against a wall. */
  const rotation = ref(0)
  /** The catalog's open category (kept while the tool is closed). */
  const category = ref<FurnitureCategory | 'all'>('all')
  const ghost = ref<FurnitureGhost | null>(null)
  /**
   * Keep the item in hand after placing it, to place several in a row. Off: the placed item
   * opens in the inspector, with a way back to the catalog. Remembered between visits.
   */
  const keepPlacing = ref(readKeep())
  watch(keepPlacing, (on) => {
    try {
      localStorage.setItem(KEEP_KEY, on ? '1' : '0')
    } catch {
      // Private mode: the choice lasts for this visit only.
    }
  })
  let lastPoint: { point: Vec2; free: boolean; tolerance: number } | null = null

  const def = computed(() => (catalogId.value ? getFurniture(catalogId.value) : undefined))

  const changeLevel = (label: string, recipe: Parameters<typeof project.changeLevel>[2]) =>
    project.changeLevel(label, editor.activeLevelId, recipe)

  /** Takes a catalog item in hand and switches to the furniture tool. */
  function choose(id: string) {
    // A new kind of item starts square; the same one keeps the angle it was turned to.
    if (id !== catalogId.value) rotation.value = 0
    catalogId.value = id
    ghost.value = null
    editor.tool = 'furniture'
  }

  /** Opens the catalog, with whatever was in hand still there. */
  function openCatalog() {
    editor.tool = 'furniture'
  }

  /** Moves the ghost to `point`. `free` (Alt) turns snapping off. */
  function hover(point: Vec2 | null, free = false, tolerance = WALL_SNAP) {
    const id = catalogId.value
    if (!id || !point) {
      ghost.value = null
      lastPoint = null
      return
    }
    lastPoint = { point, free, tolerance }
    const level = plan.level
    // Small things go on whatever top is under the pointer.
    const top = isStackable(id) ? surfaceUnder(level, point) : null
    if (top) {
      ghost.value = {
        catalogId: id,
        position: point,
        rotation: rotation.value,
        elevation: top.height,
        onItemId: top.itemId,
        blocked: false,
      }
      return
    }
    const spot = free
      ? { position: point, rotation: rotation.value }
      : snapFurniture(level, id, point, rotation.value, {
          tolerance,
          grid: editor.snap.grid ? editor.snap.gridSize : null,
        })
    ghost.value = {
      catalogId: id,
      position: spot.position,
      rotation: spot.rotation,
      elevation: defaultElevation(id, level.wallHeight),
      onItemId: null,
      blocked: blockedByWall(level, id, spot.position, spot.rotation),
    }
  }

  /** Turns the item in hand. */
  function rotateHand(step: number) {
    rotation.value = normalizeAngle((ghost.value?.rotation ?? rotation.value) + step)
    if (lastPoint) hover(lastPoint.point, lastPoint.free, lastPoint.tolerance)
  }

  /** Sets the angle of the item in hand. */
  function setHandRotation(degrees: number) {
    rotation.value = normalizeAngle(degrees)
    if (lastPoint) hover(lastPoint.point, lastPoint.free, lastPoint.tolerance)
  }

  /**
   * Puts the ghost into the plan. With `keepPlacing` on, or `keep` (Shift), the item stays in
   * hand for another one; otherwise the placed item opens in the inspector.
   */
  function place(keep = false): Id | null {
    const g = ghost.value
    if (!g) return null
    if (g.blocked) {
      showToast("It doesn't fit there: it runs into a wall")
      return null
    }
    let id: Id | null = null
    changeLevel(`Add ${def.value?.name.toLowerCase() ?? 'furniture'}`, (lv) => {
      id = addFurniture(lv, g.catalogId, g.position, g.rotation, g.elevation)
    })
    if (id) selection.select({ kind: 'furniture', id })
    if (!keep && !keepPlacing.value) {
      // Show the placed item's details; B (or Back) returns to the catalog.
      ghost.value = null
      catalogId.value = null
      lastPoint = null
      editor.tool = 'select'
    }
    return id
  }

  function leave() {
    ghost.value = null
    lastPoint = null
  }

  /** Puts the item in hand back, keeping the catalog open. */
  function drop() {
    catalogId.value = null
    leave()
  }

  /** Ends placement (the tool was switched away). The item stays in hand. */
  function cancel() {
    leave()
  }

  /** An ongoing drag of placed items, from the 2D select tool or the 3D view. */
  const moving = ref<{ ids: Id[]; blocked: boolean } | null>(null)
  let move: {
    starts: Map<Id, FurniturePose>
    /** Things standing on the dragged items, and the item each stands on. */
    riders: Map<Id, Id>
    riderStarts: Map<Id, FurniturePose>
    turn: number
    open: boolean
    last: { delta: Vec2; free: boolean; tolerance: number } | null
  } | null = null

  /** Starts dragging `anchorId` and, if it is selected, the other selected items with it. */
  function startMove(anchorId: Id) {
    const ids = new Set([anchorId])
    if (selection.isSelected('furniture', anchorId)) for (const id of selectedIds()) ids.add(id)
    const level = plan.level
    const pose = (id: Id): FurniturePose => ({
      position: { ...level.furniture[id]!.position },
      rotation: level.furniture[id]!.rotation,
    })
    const riders = new Map<Id, Id>()
    for (const id of ids) {
      for (const r of ridersOf(level, id)) if (!ids.has(r)) riders.set(r, id)
    }
    const starts = new Map<Id, FurniturePose>()
    for (const id of ids) if (level.furniture[id] && !riders.has(id)) starts.set(id, pose(id))
    const riderStarts = new Map([...riders.keys()].map((id) => [id, pose(id)] as const))
    move = { starts, riders, riderStarts, turn: 0, open: false, last: null }
    moving.value = { ids: [...starts.keys(), ...riders.keys()], blocked: false }
  }

  /** Moves the dragged items by `delta` from where they started. */
  function moveBy(delta: Vec2, free = false, tolerance = WALL_SNAP) {
    if (!move) return
    move.last = { delta, free, tolerance }
    const options = free
      ? null
      : { tolerance, grid: editor.snap.grid ? editor.snap.gridSize : null }
    const level = plan.level
    const { moves, blocked } = planFurnitureMove(level, move.starts, delta, move.turn, options)
    // Small things land on the top under them, or on the floor.
    const dragged = new Set([...move.starts.keys(), ...move.riders.keys()])
    const elevations = new Map<Id, number>()
    for (const [id, m] of moves) {
      const item = level.furniture[id]
      if (!item || !isStackable(item.catalogId)) continue
      elevations.set(id, surfaceUnder(level, m.position, dragged)?.height ?? 0)
    }
    const carried = carryRiders(move.riders, move.riderStarts, move.starts, moves)
    // Riders keep their height relative to what carries them.
    const lift = new Map<Id, number>()
    for (const [riderId, carrierId] of move.riders) {
      const carrier = elevations.get(carrierId)
      const before = level.furniture[carrierId]?.elevation
      if (carrier !== undefined && before !== undefined) lift.set(riderId, carrier - before)
    }
    if (!move.open) {
      project.begin(move.starts.size === 1 ? 'Move item' : 'Move furniture')
      move.open = true
    }
    project.changeLevel('Move furniture', editor.activeLevelId, (lv) => {
      for (const [id, m] of [...moves, ...carried]) {
        const item = lv.furniture[id]
        if (!item) continue
        const elevation = elevations.get(id) ?? item.elevation + (lift.get(id) ?? 0)
        updateFurniture(lv, id, { ...m, elevation })
      }
    })
    moving.value = { ids: [...dragged], blocked }
  }

  /** Turns the dragged items while dragging. */
  function turnMove(step: number) {
    if (!move) return
    move.turn += step
    const last = move.last ?? { delta: { x: 0, y: 0 }, free: false, tolerance: WALL_SNAP }
    moveBy(last.delta, last.free, last.tolerance)
  }

  /** Ends the drag. Items dropped into a wall go back where they were. */
  function endMove(commit: boolean) {
    if (!move) return
    if (move.open) {
      if (commit && moving.value?.blocked) {
        showToast("It doesn't fit there: it runs into a wall")
        commit = false
      }
      if (commit) project.commit()
      else project.cancel()
    }
    move = null
    moving.value = null
  }

  const selectedIds = () =>
    selection.items
      .filter((i) => i.kind === 'furniture' && i.id in plan.level.furniture)
      .map((i) => i.id)

  /**
   * Turns each selected item (furniture and stairs) around its own center. Returns false if
   * none is selected.
   */
  function rotateSelected(step: number): boolean {
    const ids = selectedIds()
    const stairs = selection.items
      .filter((i) => i.kind === 'stair' && i.id in plan.level.stairs)
      .map((i) => i.id)
    if (ids.length + stairs.length === 0) return false
    changeLevel(ids.length + stairs.length === 1 ? 'Rotate item' : 'Rotate items', (lv) => {
      for (const id of ids) {
        const item = lv.furniture[id]!
        // Things on it turn with it, around its center.
        for (const r of ridersOf(lv, id)) {
          if (ids.includes(r)) continue
          const rider = lv.furniture[r]!
          updateFurniture(lv, r, {
            position: add(item.position, rotateVec(sub(rider.position, item.position), step)),
            rotation: rider.rotation + step,
          })
        }
        updateFurniture(lv, id, { rotation: item.rotation + step })
      }
      for (const id of stairs) updateStair(lv, id, { rotation: lv.stairs[id]!.rotation + step })
    })
    return true
  }

  /** Copies the selected items next to the originals and selects the copies. */
  function duplicateSelected(): boolean {
    const ids = selectedIds()
    if (ids.length === 0) return false
    let created: Id[] = []
    changeLevel(ids.length === 1 ? 'Duplicate item' : 'Duplicate items', (lv) => {
      created = duplicateFurniture(lv, ids, { x: 30, y: 30 })
    })
    selection.set(created.slice(0, ids.length).map((id) => ({ kind: 'furniture' as const, id })))
    return true
  }

  return {
    category,
    catalogId,
    rotation,
    ghost,
    def,
    keepPlacing,
    choose,
    openCatalog,
    hover,
    rotateHand,
    setHandRotation,
    place,
    leave,
    drop,
    cancel,
    rotateSelected,
    duplicateSelected,
    moving,
    startMove,
    moveBy,
    turnMove,
    endMove,
  }
})
