<script setup lang="ts">
/**
 * Exports pictures and printouts: the 3D view as a PNG, the plan of the active floor as a
 * PNG, and every floor's plan in one PDF. Holds the hidden drawing the plan exports render.
 */
import { nextTick, ref, shallowRef } from 'vue'
import { activeViewer } from '@/features/viewer3d/viewerRegistry'
import { useEditorStore } from '@/stores/editor'
import { useProjectStore } from '@/stores/project'
import { useSelectionStore } from '@/stores/selection'
import { showToast } from '@/ui/toast'
import PlanDrawing from './PlanDrawing.vue'
import { buildPdf, PAGE_SIZES, type PdfPage } from './pdf'
import { canvasBlob, downloadBlob, fileName, svgToCanvas } from './rasterize'

const editor = useEditorStore()
const project = useProjectStore()
const selection = useSelectionStore()

const drawing = shallowRef<InstanceType<typeof PlanDrawing> | null>(null)
/** The drawing is mounted only while an export runs. */
const drawingOn = ref(false)
const busy = ref(false)

const frame = () => new Promise((r) => requestAnimationFrame(r))

/** Runs an export with the drawing mounted and no selection, then puts things back. */
async function withDrawing<T>(run: () => Promise<T>): Promise<T> {
  const levelId = editor.activeLevelId
  const items = selection.items
  const hover = selection.hover
  selection.clear()
  selection.hover = null
  drawingOn.value = true
  try {
    await nextTick()
    return await run()
  } finally {
    drawingOn.value = false
    editor.activeLevelId = levelId
    selection.set(items)
    selection.hover = hover
  }
}

/** The plan of one level, drawn twice its size for sharp prints. */
async function planCanvas(levelId: string) {
  editor.activeLevelId = levelId
  await nextTick()
  await frame()
  return svgToCanvas(drawing.value!.svg!, 2)
}

const hasWalls = (levelId: string) => Object.keys(project.project.levels[levelId]!.walls).length > 0

async function guarded(label: string, run: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  try {
    await run()
  } catch (error) {
    console.error(error)
    showToast(`Could not export ${label}.`, 'error')
  } finally {
    busy.value = false
  }
}

function exportPlanPng() {
  return guarded('the plan', async () => {
    const levelId = editor.activeLevelId
    if (!hasWalls(levelId)) {
      showToast('This floor has nothing to export yet.')
      return
    }
    await withDrawing(async () => {
      const canvas = await planCanvas(levelId)
      const level = project.project.levels[levelId]!
      const name = project.project.levelOrder.length > 1 ? level.name : 'Plan'
      downloadBlob(await canvasBlob(canvas), `${fileName(project.project.name, name)}.png`)
    })
  })
}

function exportPlansPdf() {
  return guarded('the plans', async () => {
    const ids = project.project.levelOrder.filter(hasWalls)
    if (ids.length === 0) {
      showToast('There is nothing to export yet: draw a room first.')
      return
    }
    showToast(ids.length > 1 ? `Preparing ${ids.length} pages…` : 'Preparing the PDF…')
    await withDrawing(async () => {
      const pages: PdfPage[] = []
      for (const id of ids) {
        const canvas = await planCanvas(id)
        const jpeg = new Uint8Array(await (await canvasBlob(canvas, 'image/jpeg')).arrayBuffer())
        const landscape = canvas.width >= canvas.height
        const [a, b] = PAGE_SIZES.a4
        pages.push({
          jpeg,
          width: canvas.width,
          height: canvas.height,
          size: landscape ? [a, b] : [b, a],
        })
      }
      const pdf = buildPdf(pages, { title: project.project.name })
      downloadBlob(
        new Blob([pdf], { type: 'application/pdf' }),
        `${fileName(project.project.name, 'Plans')}.pdf`,
      )
    })
  })
}

function export3dPng() {
  return guarded('the 3D view', async () => {
    const layout = editor.layout
    // The 3D view must be on screen: show it, full width, for the moment.
    if (layout === '2d') editor.layout = '3d'
    try {
      const start = performance.now()
      while (!activeViewer.value && performance.now() - start < 10000) await frame()
      if (!activeViewer.value) throw new Error('The 3D view did not start')
      const url = await activeViewer.value.capture()
      const blob = await (await fetch(url)).blob()
      downloadBlob(blob, `${fileName(project.project.name, '3D view')}.png`)
    } finally {
      editor.layout = layout
    }
  })
}

defineExpose({ exportPlanPng, exportPlansPdf, export3dPng, busy })
</script>

<template>
  <div v-if="drawingOn" class="stage" aria-hidden="true">
    <PlanDrawing ref="drawing" />
  </div>
</template>

<style scoped>
/* Laid out (so styles compute) but out of sight. */
.stage {
  position: fixed;
  top: 0;
  left: -100000px;
  pointer-events: none;
}
</style>
