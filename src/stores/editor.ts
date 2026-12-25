import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { DEFAULTS } from '@/core/model/defaults'
import { DEFAULT_STYLE } from '@/core/openings/styles'
import { STAIR_DEFAULTS } from '@/core/operations/stairs'
import type { WallKind } from '@/core/model/types'
import { useProjectStore } from './project'

export type BuildTool =
  | 'select'
  | 'wall'
  | 'room'
  | 'door'
  | 'window'
  | 'arch'
  | 'measure'
  | 'paint'
  | 'furniture'
  | 'fence'
  | 'stairs'
  | 'area'
  /** Not on the tool rail: started from the Background section of the inspector. */
  | 'calibrate'

export type ViewLayout = '2d' | '3d' | 'split'

/** How walls are shown in 3D. */
export type WallDisplay = 'up' | 'cutaway' | 'down'

export interface SnapSettings {
  grid: boolean
  gridSize: number
  angle: boolean
  angleStep: number
  objects: boolean
}

export interface WallToolOptions {
  thickness: number
  kind: WallKind
}

export interface StairToolOptions {
  width: number
  length: number
}

export interface OpeningToolOptions {
  /** Style id from core/openings/styles.ts. */
  catalogId: string
  width: number
  height: number
  sillHeight: number
}

export type CameraMode = 'orbit' | 'walk'

/** UI state of the editor. Nothing here is saved in the project file. */
export const useEditorStore = defineStore('editor', () => {
  const projectStore = useProjectStore()

  const tool = ref<BuildTool>('select')
  const activeLevelId = ref(projectStore.project.levelOrder[0]!)
  const showDimensions = ref(true)
  const layout = ref<ViewLayout>('split')
  const wallDisplay = ref<WallDisplay>('cutaway')
  const showRoof = ref(true)
  /** 3D camera: orbiting the house, or walking through it at eye height. */
  const cameraMode = ref<CameraMode>('orbit')
  /** Time of day in the 3D view, in hours (13.5 = half past one). */
  const timeOfDay = ref(13)
  /** Bumped to ask the plan view to fit everything in view. */
  const fitRequest = ref(0)
  const snap = ref<SnapSettings>({
    grid: true,
    gridSize: 10,
    angle: true,
    angleStep: 15,
    objects: true,
  })
  const wallOptions = ref<WallToolOptions>({
    thickness: DEFAULTS.exteriorWallThickness,
    kind: 'full',
  })
  const openingOptions = ref<Record<'door' | 'window' | 'arch', OpeningToolOptions>>({
    door: { ...DEFAULTS.door, sillHeight: 0, catalogId: DEFAULT_STYLE.door },
    window: { ...DEFAULTS.window, catalogId: DEFAULT_STYLE.window },
    arch: { ...DEFAULTS.arch, sillHeight: 0, catalogId: DEFAULT_STYLE.arch },
  })

  const stairOptions = ref<StairToolOptions>({ ...STAIR_DEFAULTS })
  /** Preset id from AREA_PRESETS for new outdoor areas. */
  const areaPreset = ref('lawn')

  // Keep the active level valid when levels are removed or a project is opened.
  watch(
    () => projectStore.project.levelOrder,
    (order) => {
      if (!order.includes(activeLevelId.value)) activeLevelId.value = order[0]!
    },
  )

  return {
    tool,
    activeLevelId,
    showDimensions,
    layout,
    wallDisplay,
    showRoof,
    cameraMode,
    timeOfDay,
    fitRequest,
    snap,
    wallOptions,
    openingOptions,
    stairOptions,
    areaPreset,
  }
})
