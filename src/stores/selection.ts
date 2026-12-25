import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { Id } from '@/core/model/types'

export type SelectableKind = 'wall' | 'node' | 'opening' | 'room' | 'furniture' | 'roof'

export interface SelectionItem {
  kind: SelectableKind
  id: Id
}

export const useSelectionStore = defineStore('selection', () => {
  const items = ref<SelectionItem[]>([])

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

  function clear() {
    items.value = []
  }

  return { items, isEmpty, single, isSelected, select, clear }
})
