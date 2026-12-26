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
import TopBar, { type ExportKind, type HelpKind } from './TopBar.vue'
import ExportHost from '@/features/export/ExportHost.vue'
import ShortcutsDialog from '@/features/help/ShortcutsDialog.vue'
import WelcomeDialog from '@/features/help/WelcomeDialog.vue'
import { useShortcuts } from './useShortcuts'
import AppButton from '@/ui/AppButton.vue'
import { useCompactLayout } from '@/ui/useMediaQuery'

const { project, editor, selection, deleteSelection } = useInspector()
const planEditor = ref<InstanceType<typeof PlanEditor> | null>(null)
const levels = ref<InstanceType<typeof LevelSwitcher> | null>(null)
const exporter = ref<InstanceType<typeof ExportHost> | null>(null)

/** Shown once, on a first visit to an empty project; Help › Getting started brings it back. */
const WELCOMED_KEY = 'house-designer:welcomed'
const dialog = ref<HelpKind | null>(null)
function closeDialog() {
  if (dialog.value === 'welcome') localStorage.setItem(WELCOMED_KEY, '1')
  dialog.value = null
}

function runExport(kind: ExportKind) {
  const e = exporter.value
  if (!e) return
  if (kind === '3d') void e.export3dPng()
  else if (kind === 'plan') void e.exportPlanPng()
  else void e.exportPlansPdf()
}

function startDrawing() {
  closeDialog()
  editor.tool = 'room'
  if (editor.layout === '3d') editor.layout = 'split'
  showToast('Drag on the plan to draw your first room')
}
function showShortcutsFromWelcome() {
  closeDialog()
  dialog.value = 'shortcuts'
}
async function sampleFromWelcome() {
  closeDialog()
  await loadSample()
}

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

/** Phones: the panes stack, the tools run along the bottom, and Done stands in for Esc. */
const compact = useCompactLayout()
function done() {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
}

if (!localStorage.getItem(WELCOMED_KEY) && !hasContent()) dialog.value = 'welcome'

useShortcuts({
  showShortcuts: () => (dialog.value = dialog.value === 'shortcuts' ? null : 'shortcuts'),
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
  <div class="workspace" :class="{ compact }">
    <TopBar
      :exporting="exporter?.busy"
      @new="newProject"
      @open="open"
      @save="save"
      @sample="loadSample"
      @export="runExport"
      @help="(kind) => (dialog = kind)"
    />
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
        <AppButton
          v-if="compact && !['select', 'furniture', 'paint'].includes(editor.tool)"
          class="done"
          icon="check"
          label="Done"
          variant="primary"
          @click="done"
        />
      </main>
      <InspectorPanel />
    </div>
    <StatusBar
      v-if="!compact"
      :hint="hint"
      :pointer="pointer"
      :zoom="zoom"
      @zoom-in="planEditor?.zoomBy(1.25)"
      @zoom-out="planEditor?.zoomBy(0.8)"
      @fit="planEditor?.fitToPlan()"
    />
    <ExportHost ref="exporter" />
    <WelcomeDialog
      v-if="dialog === 'welcome'"
      @close="closeDialog"
      @draw="startDrawing"
      @sample="sampleFromWelcome"
      @shortcuts="showShortcutsFromWelcome"
    />
    <ShortcutsDialog v-if="dialog === 'shortcuts'" @close="closeDialog" />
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
.done {
  position: absolute;
  right: 12px;
  bottom: 12px;
  z-index: 5;
  box-shadow: var(--shadow-lg);
}

/* Phones: plan and 3D one above the other, then the inspector sheet, then the tools. */
.compact .body {
  flex-direction: column;
}
.compact .stage {
  order: 1;
  min-height: 0;
}
.compact .stage.split {
  flex-direction: column;
}
.compact .stage.split .plan {
  border-right: 0;
  border-bottom: 1px solid var(--border);
}
.compact .body > :deep(.inspector) {
  order: 2;
}
.compact .body > :deep(.rail) {
  order: 3;
}
</style>
