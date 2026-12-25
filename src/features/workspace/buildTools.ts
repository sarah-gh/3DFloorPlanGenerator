import type { IconName } from '@/ui/icons'
import type { BuildTool } from '@/stores/editor'

export interface ToolEntry {
  id: BuildTool
  label: string
  icon: IconName
  key: string
  /** What the tool does, for its tooltip. */
  hint: string
  /** Tools of a group sit together on the rail. */
  group: 'select' | 'build' | 'openings' | 'levels' | 'outdoor' | 'decorate' | 'measure'
  /** Works in the 3D view too (the others need the plan). */
  in3d?: boolean
}

/** Build tools in rail order, with their keyboard shortcuts. */
export const BUILD_TOOLS: ToolEntry[] = [
  {
    id: 'select',
    label: 'Select',
    icon: 'select',
    key: 'V',
    group: 'select',
    in3d: true,
    hint: 'Click to select, drag to move, drag on empty space to select several',
  },
  {
    id: 'room',
    label: 'Room',
    icon: 'room',
    key: 'R',
    group: 'build',
    hint: 'Drag a rectangle to build four walls',
  },
  {
    id: 'wall',
    label: 'Wall',
    icon: 'wall',
    key: 'W',
    group: 'build',
    hint: 'Click corner by corner; type a length and press Enter',
  },
  {
    id: 'door',
    label: 'Door',
    icon: 'door',
    key: 'D',
    group: 'openings',
    hint: 'Click on a wall to put a door in it',
  },
  {
    id: 'window',
    label: 'Window',
    icon: 'window',
    key: 'N',
    group: 'openings',
    hint: 'Click on a wall to put a window in it',
  },
  {
    id: 'arch',
    label: 'Arch',
    icon: 'arch',
    key: 'A',
    group: 'openings',
    hint: 'An opening without a door',
  },
  {
    id: 'stairs',
    label: 'Stairs',
    icon: 'stairs',
    key: 'S',
    group: 'levels',
    hint: 'Stairs up to the floor above; R turns them',
  },
  {
    id: 'fence',
    label: 'Fence',
    icon: 'fence',
    key: 'E',
    group: 'outdoor',
    hint: 'Click post by post; fences make no rooms',
  },
  {
    id: 'area',
    label: 'Outdoor area',
    icon: 'tree',
    key: 'L',
    group: 'outdoor',
    hint: 'Lawn, patio, path, deck or flower bed: drag a rectangle or click corners. Plants and trees are in Furniture › Garden',
  },
  {
    id: 'measure',
    label: 'Measure',
    icon: 'measure',
    key: 'M',
    group: 'measure',
    hint: 'Click two points to measure between them',
  },
  {
    id: 'paint',
    label: 'Paint',
    icon: 'brush',
    key: 'P',
    group: 'decorate',
    in3d: true,
    hint: 'Colors and materials for walls, floors, roof and garden',
  },
  {
    id: 'furniture',
    label: 'Furniture',
    icon: 'sofa',
    key: 'B',
    group: 'decorate',
    in3d: true,
    hint: 'Pick from the catalog and place it',
  },
]
