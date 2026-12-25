import type { IconName } from '@/ui/icons'
import type { BuildTool } from '@/stores/editor'

export interface ToolEntry {
  id: BuildTool
  label: string
  icon: IconName
  key: string
}

/** Build tools in rail order, with their keyboard shortcuts. */
export const BUILD_TOOLS: ToolEntry[] = [
  { id: 'select', label: 'Select', icon: 'select', key: 'V' },
  { id: 'room', label: 'Room', icon: 'room', key: 'R' },
  { id: 'wall', label: 'Wall', icon: 'wall', key: 'W' },
  { id: 'door', label: 'Door', icon: 'door', key: 'D' },
  { id: 'window', label: 'Window', icon: 'window', key: 'N' },
  { id: 'arch', label: 'Arch', icon: 'arch', key: 'A' },
  { id: 'measure', label: 'Measure', icon: 'measure', key: 'M' },
  { id: 'paint', label: 'Paint', icon: 'brush', key: 'P' },
  { id: 'furniture', label: 'Furniture', icon: 'sofa', key: 'B' },
]
