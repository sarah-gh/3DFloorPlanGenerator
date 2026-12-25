import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { useProjectStore } from './project'

/** Top-level editing modes, as in Sims build mode. */
export type EditorMode = 'build' | 'paint' | 'furnish' | 'roof'

export type BuildTool = 'select' | 'wall' | 'room' | 'door' | 'window' | 'arch' | 'measure'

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

/** UI state of the editor. Nothing here is saved in the project file. */
export const useEditorStore = defineStore('editor', () => {
  const projectStore = useProjectStore()

  const mode = ref<EditorMode>('build')
  const tool = ref<BuildTool>('wall')
  const layout = ref<ViewLayout>('split')
  const wallDisplay = ref<WallDisplay>('cutaway')
  const activeLevelId = ref(projectStore.project.levelOrder[0]!)
  const snap = ref<SnapSettings>({
    grid: true,
    gridSize: 10,
    angle: true,
    angleStep: 15,
    objects: true,
  })

  // Keep the active level valid when levels are removed or a project is opened.
  watch(
    () => projectStore.project.levelOrder,
    (order) => {
      if (!order.includes(activeLevelId.value)) activeLevelId.value = order[0]!
    },
  )

  return { mode, tool, layout, wallDisplay, activeLevelId, snap }
})
