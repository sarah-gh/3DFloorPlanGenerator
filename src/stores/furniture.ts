import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { getFurniture } from '@/core/furniture/catalog'
import {
  blockedByWall,
  normalizeAngle,
  planFurnitureMove,
  snapFurniture,
  type FurniturePose,
} from '@/core/furniture/placement'
import { addFurniture, duplicateFurniture, updateFurniture } from '@/core/operations/furniture'
import { updateStair } from '@/core/operations/stairs'
import type { Id, Vec2 } from '@/core/model/types'
import { showToast } from '@/ui/toast'
import { useEditorStore } from './editor'
import { usePlanStore } from './plan'
import { useProjectStore } from './project'
import { useSelectionStore } from './selection'

/** How far (cm) from a wall an item's back still snaps against it. */
export const WALL_SNAP = 25

/** Where the item in hand would go. Not part of the project until it is placed. */
export interface FurnitureGhost {
  catalogId: string
  position: Vec2
  rotation: number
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
  const ghost = ref<FurnitureGhost | null>(null)
  let lastPoint: { point: Vec2; free: boolean; tolerance: number } | null = null

  const def = computed(() => (catalogId.value ? getFurniture(catalogId.value) : undefined))

  const changeLevel = (label: string, recipe: Parameters<typeof project.changeLevel>[2]) =>
    project.changeLevel(label, editor.activeLevelId, recipe)

  /** Takes a catalog item in hand and switches to the furniture tool. */
  function choose(id: string) {
    catalogId.value = id
    rotation.value = 0
    ghost.value = null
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
      blocked: blockedByWall(level, id, spot.position, spot.rotation),
    }
  }

  /** Turns the item in hand. */
  function rotateHand(step: number) {
    rotation.value = normalizeAngle((ghost.value?.rotation ?? rotation.value) + step)
    if (lastPoint) hover(lastPoint.point, lastPoint.free, lastPoint.tolerance)
  }

  /** Puts the ghost into the plan. `keep` keeps the item in hand for another one. */
  function place(keep = false): Id | null {
    const g = ghost.value
    if (!g) return null
    if (g.blocked) {
      showToast("It doesn't fit there: it runs into a wall")
      return null
    }
    let id: Id | null = null
    changeLevel(`Add ${def.value?.name.toLowerCase() ?? 'furniture'}`, (lv) => {
      id = addFurniture(lv, g.catalogId, g.position, g.rotation)
    })
    if (id) selection.select({ kind: 'furniture', id })
    if (!keep) {
      ghost.value = null
      editor.tool = 'select'
    }
    return id
  }

  function leave() {
    ghost.value = null
    lastPoint = null
  }

  /** Ends placement (the tool was switched away). The item stays in hand. */
  function cancel() {
    leave()
  }

  /** An ongoing drag of placed items, from the 2D select tool or the 3D view. */
  const moving = ref<{ ids: Id[]; blocked: boolean } | null>(null)
  let move: {
    starts: Map<Id, FurniturePose>
    turn: number
    open: boolean
    last: { delta: Vec2; free: boolean; tolerance: number } | null
  } | null = null

  /** Starts dragging `anchorId` and, if it is selected, the other selected items with it. */
  function startMove(anchorId: Id) {
    const ids = new Set([anchorId])
    if (selection.isSelected('furniture', anchorId)) for (const id of selectedIds()) ids.add(id)
    const starts = new Map<Id, FurniturePose>()
    for (const id of ids) {
      const item = plan.level.furniture[id]
      if (item) starts.set(id, { position: { ...item.position }, rotation: item.rotation })
    }
    move = { starts, turn: 0, open: false, last: null }
    moving.value = { ids: [...starts.keys()], blocked: false }
  }

  /** Moves the dragged items by `delta` from where they started. */
  function moveBy(delta: Vec2, free = false, tolerance = WALL_SNAP) {
    if (!move) return
    move.last = { delta, free, tolerance }
    const options = free
      ? null
      : { tolerance, grid: editor.snap.grid ? editor.snap.gridSize : null }
    const { moves, blocked } = planFurnitureMove(plan.level, move.starts, delta, move.turn, options)
    if (!move.open) {
      project.begin(move.starts.size === 1 ? 'Move item' : 'Move furniture')
      move.open = true
    }
    project.changeLevel('Move furniture', editor.activeLevelId, (lv) => {
      for (const [id, m] of moves) if (lv.furniture[id]) updateFurniture(lv, id, m)
    })
    moving.value = { ids: [...move.starts.keys()], blocked }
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
      for (const id of ids) updateFurniture(lv, id, { rotation: lv.furniture[id]!.rotation + step })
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
    selection.set(created.map((id) => ({ kind: 'furniture' as const, id })))
    return true
  }

  return {
    catalogId,
    rotation,
    ghost,
    def,
    choose,
    hover,
    rotateHand,
    place,
    leave,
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
