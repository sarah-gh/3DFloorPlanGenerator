import { onBeforeUnmount, onMounted } from 'vue'
import { useEditorStore } from '@/stores/editor'
import { usePlanStore } from '@/stores/plan'
import { useProjectStore } from '@/stores/project'
import { useSelectionStore } from '@/stores/selection'
import { BUILD_TOOLS } from './buildTools'

export interface ShortcutActions {
  /** The plan editor gets the first chance at each key (tool input, Space to pan). */
  forwardToPlan: (e: KeyboardEvent) => boolean
  deleteSelection: () => void
  save: () => void
  open: () => void
  fit: () => void
  zoomBy: (factor: number) => void
}

const isTyping = (e: KeyboardEvent) => {
  const el = e.target as HTMLElement | null
  return (
    !!el &&
    (el.tagName === 'INPUT' ||
      el.tagName === 'TEXTAREA' ||
      el.tagName === 'SELECT' ||
      el.isContentEditable)
  )
}

export function useShortcuts(actions: ShortcutActions) {
  const project = useProjectStore()
  const editor = useEditorStore()
  const plan = usePlanStore()
  const selection = useSelectionStore()

  function onKey(e: KeyboardEvent) {
    if (isTyping(e)) return
    if (actions.forwardToPlan(e)) {
      e.preventDefault()
      return
    }
    if (e.type !== 'keydown') return

    const mod = e.ctrlKey || e.metaKey
    const key = e.key.toLowerCase()
    const handled = (() => {
      if (mod && key === 'z' && !e.shiftKey) return (project.undo(), true)
      if ((mod && key === 'z' && e.shiftKey) || (mod && key === 'y')) return (project.redo(), true)
      if (mod && key === 's') return (actions.save(), true)
      if (mod && key === 'o') return (actions.open(), true)
      if (mod && key === 'a') {
        selection.set(Object.keys(plan.level.walls).map((id) => ({ kind: 'wall' as const, id })))
        return true
      }
      if (mod || e.altKey) return false
      if (key === 'delete' || key === 'backspace') return (actions.deleteSelection(), true)
      if (key === 'escape') return (selection.clear(), true)
      if (key === 'f') return (actions.fit(), true)
      if (key === 'g') return ((editor.snap.grid = !editor.snap.grid), true)
      if (key === '+' || key === '=') return (actions.zoomBy(1.25), true)
      if (key === '-') return (actions.zoomBy(0.8), true)
      const tool = BUILD_TOOLS.find((t) => t.key.toLowerCase() === key)
      if (tool) return ((editor.tool = tool.id), true)
      return false
    })()
    if (handled) e.preventDefault()
  }

  onMounted(() => {
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('keydown', onKey)
    window.removeEventListener('keyup', onKey)
  })
}
