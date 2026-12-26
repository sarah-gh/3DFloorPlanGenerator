/** Every keyboard shortcut, grouped, for the shortcuts window. Tools come from BUILD_TOOLS. */
import { BUILD_TOOLS } from '@/features/workspace/buildTools'

export interface ShortcutRow {
  keys: string[]
  action: string
}
export interface ShortcutGroup {
  title: string
  rows: ShortcutRow[]
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Tools',
    rows: BUILD_TOOLS.map((t) => ({ keys: [t.key], action: t.label })),
  },
  {
    title: 'Drawing',
    rows: [
      { keys: ['Enter'], action: 'Finish a wall, fence or area; confirm a typed length' },
      { keys: ['Esc'], action: 'Cancel, put back the item in hand, leave the tool' },
      { keys: ['Alt'], action: 'Hold to draw or move without snapping' },
      { keys: ['G'], action: 'Grid snapping on or off' },
      { keys: ['Delete'], action: 'Delete the selection' },
      { keys: ['Ctrl', 'A'], action: 'Select all walls' },
    ],
  },
  {
    title: 'Furniture',
    rows: [
      { keys: ['B'], action: 'Open the catalog; from a placed item, back to the catalog' },
      { keys: ['R'], action: 'Turn the item in hand a quarter (Shift: 15°)' },
      { keys: [',', '.'], action: 'Turn the selected furniture (Shift: 15°)' },
      { keys: ['Ctrl', 'D'], action: 'Duplicate the selected furniture' },
      { keys: ['Shift', 'Click'], action: 'Place one and keep another in hand' },
    ],
  },
  {
    title: 'Stairs',
    rows: [
      { keys: ['R'], action: 'Turn the stairs while placing (Shift: 15°)' },
      { keys: ['T'], action: 'Make L-shaped stairs turn the other way' },
    ],
  },
  {
    title: 'View',
    rows: [
      { keys: ['1'], action: 'Plan only' },
      { keys: ['2'], action: 'Plan and 3D side by side' },
      { keys: ['3'], action: '3D only' },
      { keys: ['F'], action: 'Fit the plan in view' },
      { keys: ['+', '−'], action: 'Zoom the plan in and out' },
      { keys: ['Space'], action: 'Hold and drag to pan the plan (or the middle mouse button)' },
      { keys: ['Page Up', 'Page Down'], action: 'Floor above / below' },
    ],
  },
  {
    title: 'Walking (3D)',
    rows: [
      { keys: ['K'], action: 'Walk inside, or back to the overview' },
      { keys: ['W', 'A', 'S', 'D'], action: 'Walk (or the arrow keys); Shift runs' },
      { keys: ['Double-click'], action: 'Walk to that spot on the floor' },
    ],
  },
  {
    title: 'File',
    rows: [
      { keys: ['Ctrl', 'Z'], action: 'Undo' },
      { keys: ['Ctrl', 'Y'], action: 'Redo (or Ctrl+Shift+Z)' },
      { keys: ['Ctrl', 'S'], action: 'Save the project file' },
      { keys: ['Ctrl', 'O'], action: 'Open a project file' },
      { keys: ['?'], action: 'This list' },
    ],
  },
]
