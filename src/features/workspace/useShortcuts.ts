import { onBeforeUnmount, onMounted } from 'vue'
import { useEditorStore } from '@/stores/editor'
import { usePlanStore } from '@/stores/plan'
import { useProjectStore } from '@/stores/project'
import { useSelectionStore } from '@/stores/selection'
import { useFurnitureStore } from '@/stores/furniture'
import { BUILD_TOOLS } from './buildTools'

export interface ShortcutActions {
  /** The plan editor gets the first chance at each key (tool input, Space to pan). */
  forwardToPlan: (e: KeyboardEvent) => boolean
  deleteSelection: () => void
  save: () => void
  open: () => void
  fit: () => void
  zoomBy: (factor: number) => void
  /** Moves to the floor above (+1) or below (-1). */
  changeLevel: (step: number) => void
  /** Opens (or closes) the list of shortcuts. */
  showShortcuts: () => void
}

/** Keys that move the camera in walk mode (the 3D view handles them). */
export const WALK_KEYS = new Set([
  'w',
  'a',
  's',
  'd',
  'arrowup',
  'arrowdown',
  'arrowleft',
  'arrowright',
  'shift',
])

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
  const furniture = useFurnitureStore()

  /** Shortcuts with Ctrl (or Cmd on macOS). */
  const withModifier: Record<string, (e: KeyboardEvent) => void> = {
    z: (e) => (e.shiftKey ? project.redo() : project.undo()),
    y: () => project.redo(),
    s: () => actions.save(),
    o: () => actions.open(),
    d: () => furniture.duplicateSelected(),
    a: () => selection.set(Object.keys(plan.level.walls).map((id) => ({ kind: 'wall', id }))),
  }

  /** Single-key shortcuts. Tool keys come from BUILD_TOOLS. */
  const plain: Record<string, (e: KeyboardEvent) => void> = {
    // Rotate the selected furniture: a quarter turn, or 15° with Shift.
    ',': (e) => furniture.rotateSelected(e.shiftKey ? -15 : -90),
    '.': (e) => furniture.rotateSelected(e.shiftKey ? 15 : 90),
    '<': () => furniture.rotateSelected(-15),
    '>': () => furniture.rotateSelected(15),
    delete: () => actions.deleteSelection(),
    backspace: () => actions.deleteSelection(),
    escape: () => {
      // With furniture in hand, put it back first and keep the catalog open.
      if (editor.tool === 'furniture' && furniture.catalogId) furniture.drop()
      else if (editor.tool !== 'select') editor.tool = 'select'
      else if (selection.items.length > 0) selection.clear()
      else if (editor.cameraMode === 'walk') editor.cameraMode = 'orbit'
    },
    f: () => actions.fit(),
    g: () => (editor.snap.grid = !editor.snap.grid),
    '+': () => actions.zoomBy(1.25),
    '=': () => actions.zoomBy(1.25),
    '-': () => actions.zoomBy(0.8),
    pageup: () => actions.changeLevel(1),
    pagedown: () => actions.changeLevel(-1),
    k: () => {
      editor.cameraMode = editor.cameraMode === 'walk' ? 'orbit' : 'walk'
      if (editor.cameraMode === 'walk' && editor.layout === '2d') editor.layout = 'split'
    },
    '?': () => actions.showShortcuts(),
    '1': () => (editor.layout = '2d'),
    '2': () => (editor.layout = 'split'),
    '3': () => (editor.layout = '3d'),
  }
  for (const t of BUILD_TOOLS) plain[t.key.toLowerCase()] = () => (editor.tool = t.id)

  function onKey(e: KeyboardEvent) {
    if (isTyping(e)) return
    const walking = editor.cameraMode === 'walk' && editor.layout !== '2d'
    if (walking && !e.ctrlKey && !e.metaKey && WALK_KEYS.has(e.key.toLowerCase())) return
    if (actions.forwardToPlan(e)) {
      e.preventDefault()
      return
    }
    if (e.type !== 'keydown') return

    const key = e.key.toLowerCase()
    // Furniture in hand or being dragged in the 3D view (the plan may not be shown).
    if (key === 'escape' && furniture.moving) {
      e.preventDefault()
      furniture.endMove(false)
      return
    }
    if (key === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const step = e.shiftKey ? 15 : 90
      if (furniture.moving) {
        e.preventDefault()
        furniture.turnMove(step)
        return
      }
      if (editor.tool === 'furniture' && furniture.catalogId) {
        e.preventDefault()
        furniture.rotateHand(step)
        return
      }
    }
    const action = e.ctrlKey || e.metaKey ? withModifier[key] : e.altKey ? undefined : plain[key]
    if (!action) return
    e.preventDefault()
    action(e)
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
