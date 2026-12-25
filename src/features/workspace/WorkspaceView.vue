<script setup lang="ts">
import { BUILD_TOOLS } from './buildTools'
/** The main screen: top bar, tool rail, plan editor, inspector and status bar. */
import { computed, defineAsyncComponent, ref } from 'vue'
import { createProject } from '@/core/model/factory'
import { ProjectFormatError } from '@/core/model/serialize'
import type { Project } from '@/core/model/types'
import PlanEditor from '@/features/editor2d/PlanEditor.vue'
// Three.js is large: load the 3D view in its own chunk, so the plan editor shows first.
const Viewer3D = defineAsyncComponent(() => import('@/features/viewer3d/Viewer3D.vue'))
import InspectorPanel from '@/features/inspector/InspectorPanel.vue'
import { useInspector } from '@/features/inspector/useInspector'
import { downloadProject, pickProjectFile } from '@/features/project/projectFile'
import { createSampleHouse } from '@/features/project/sampleHouse'
import { confirmDialog } from '@/ui/dialog'
import { showToast } from '@/ui/toast'
import StatusBar from './StatusBar.vue'
import ToolOptions from './ToolOptions.vue'
import ToolRail from './ToolRail.vue'
import LevelSwitcher from './LevelSwitcher.vue'
import TopBar from './TopBar.vue'
import { useShortcuts } from './useShortcuts'

const { project, editor, selection, deleteSelection } = useInspector()
const planEditor = ref<InstanceType<typeof PlanEditor> | null>(null)
const levels = ref<InstanceType<typeof LevelSwitcher> | null>(null)

// The plan's hint, or in the 3D-only layout what the current tool does.
const hint = computed(
  () => planEditor.value?.hint || (BUILD_TOOLS.find((t) => t.id === editor.tool)?.hint ?? ''),
)
const pointer = computed(() => planEditor.value?.pointer ?? null)
const zoom = computed(() => planEditor.value?.zoom ?? 1)

const hasContent = () =>
  project.project.levelOrder.some((id) => Object.keys(project.project.levels[id]!.walls).length > 0)

async function replaceProject(next: Project, question: string) {
  if (
    hasContent() &&
    !(await confirmDialog({
      title: question,
      message: 'The current house will be replaced. Save it first if you want to keep it.',
      confirmLabel: 'Replace',
      danger: true,
    }))
  ) {
    return
  }
  selection.clear()
  editor.tool = 'select'
  project.open(next)
  requestAnimationFrame(() => planEditor.value?.fitToPlan())
}

const newProject = () => replaceProject(createProject(), 'Start a new house?')
const loadSample = () => replaceProject(createSampleHouse(), 'Open the sample house?')
const save = () => {
  downloadProject(project.project)
  showToast('House saved to your downloads')
}
async function open() {
  try {
    const next = await pickProjectFile()
    if (next) await replaceProject(next, `Open "${next.name}"?`)
  } catch (error) {
    showToast(
      error instanceof ProjectFormatError ? error.message : 'Could not open the file.',
      'error',
    )
  }
}

useShortcuts({
  forwardToPlan: (e) => planEditor.value?.handleKey(e) ?? false,
  changeLevel: (step) => levels.value?.go(step),
  deleteSelection,
  save,
  open,
  fit: () => planEditor.value?.fitToPlan(),
  zoomBy: (f) => planEditor.value?.zoomBy(f),
})
</script>

<template>
  <div class="workspace">
    <TopBar @new="newProject" @open="open" @save="save" @sample="loadSample" />
    <div class="body">
      <ToolRail />
      <main class="stage" :class="editor.layout">
        <section v-if="editor.layout !== '3d'" class="pane plan" aria-label="Floor plan">
          <ToolOptions />
          <PlanEditor ref="planEditor" />
        </section>
        <section v-if="editor.layout !== '2d'" class="pane view3d" aria-label="3D view">
          <Viewer3D />
        </section>
        <LevelSwitcher ref="levels" />
      </main>
      <InspectorPanel />
    </div>
    <StatusBar
      :hint="hint"
      :pointer="pointer"
      :zoom="zoom"
      @zoom-in="planEditor?.zoomBy(1.25)"
      @zoom-out="planEditor?.zoomBy(0.8)"
      @fit="planEditor?.fitToPlan()"
    />
  </div>
</template>

<style scoped>
.workspace {
  display: flex;
  flex-direction: column;
  height: 100%;
}
.body {
  display: flex;
  flex: 1;
  min-height: 0;
}
.stage {
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;
}
.pane {
  position: relative;
  flex: 1;
  min-width: 0;
  overflow: hidden;
}
.stage.split .plan {
  border-right: 1px solid var(--border);
}
</style>
