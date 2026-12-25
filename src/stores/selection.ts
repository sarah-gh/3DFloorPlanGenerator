import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { Id } from '@/core/model/types'
import { usePlanStore } from './plan'

export type SelectableKind =
  'wall' | 'node' | 'opening' | 'room' | 'furniture' | 'roof' | 'stair' | 'area'

export interface SelectionItem {
  kind: SelectableKind
  id: Id
}

export const useSelectionStore = defineStore('selection', () => {
  const plan = usePlanStore()
  const items = ref<SelectionItem[]>([])
  /** What the pointer is over, for highlighting. */
  const hover = ref<SelectionItem | null>(null)

  const isEmpty = computed(() => items.value.length === 0)
  /** The selected item when exactly one is selected. */
  const single = computed(() => (items.value.length === 1 ? items.value[0]! : null))

  const isSelected = (kind: SelectableKind, id: Id) =>
    items.value.some((item) => item.kind === kind && item.id === id)

  function select(item: SelectionItem, additive = false) {
    if (!additive) {
      items.value = [item]
    } else if (isSelected(item.kind, item.id)) {
      items.value = items.value.filter((i) => !(i.kind === item.kind && i.id === item.id))
    } else {
      items.value = [...items.value, item]
    }
  }

  function set(next: SelectionItem[]) {
    items.value = next
  }

  function clear() {
    items.value = []
  }

  // Drop items that no longer exist (after delete, undo, or opening another project).
  const exists = (item: SelectionItem): boolean => {
    const level = plan.level
    switch (item.kind) {
      case 'wall':
        return item.id in level.walls
      case 'node':
        return item.id in level.nodes
      case 'opening':
        return item.id in level.openings
      case 'furniture':
        return item.id in level.furniture
      case 'roof':
        return item.id in level.roofs
      case 'stair':
        return item.id in level.stairs
      case 'area':
        return item.id in level.areas
      case 'room':
        return plan.rooms.some((r) => r.id === item.id)
    }
  }
  watch(
    () => [plan.rooms, plan.level],
    () => {
      const valid = items.value.filter(exists)
      if (valid.length !== items.value.length) items.value = valid
      if (hover.value && !exists(hover.value)) hover.value = null
    },
  )

  return { items, hover, isEmpty, single, isSelected, select, set, clear }
})
