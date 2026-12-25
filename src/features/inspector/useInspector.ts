import { computed } from 'vue'
import { deleteItems } from '@/core/operations/delete'
import { useEditorStore } from '@/stores/editor'
import { usePlanStore } from '@/stores/plan'
import { useProjectStore } from '@/stores/project'
import { useSelectionStore } from '@/stores/selection'

/** Shared helpers for inspector panels. */
export function useInspector() {
  const project = useProjectStore()
  const editor = useEditorStore()
  const plan = usePlanStore()
  const selection = useSelectionStore()

  const units = computed(() => project.project.settings.units)

  const changeLevel = (label: string, recipe: Parameters<typeof project.changeLevel>[2]) =>
    project.changeLevel(label, editor.activeLevelId, recipe)

  function deleteSelection() {
    const items = [...selection.items]
    if (items.length === 0) return
    changeLevel(items.length === 1 ? `Delete ${items[0]!.kind}` : 'Delete selection', (level) =>
      deleteItems(level, items),
    )
    selection.clear()
  }

  return { project, editor, plan, selection, units, changeLevel, deleteSelection }
}
