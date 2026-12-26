<script setup lang="ts">
import AppIcon from '@/ui/AppIcon.vue'
import IconButton from '@/ui/IconButton.vue'
import MenuButton, { type MenuItem } from '@/ui/MenuButton.vue'
import SegmentedControl from '@/ui/SegmentedControl.vue'
import { useEditorStore, type ViewLayout } from '@/stores/editor'
import { useProjectStore } from '@/stores/project'
import { useCompactLayout } from '@/ui/useMediaQuery'

const project = useProjectStore()
const editor = useEditorStore()
const layouts: { value: ViewLayout; label: string }[] = [
  { value: '2d', label: 'Plan' },
  { value: 'split', label: 'Split' },
  { value: '3d', label: '3D' },
]
export type ExportKind = '3d' | 'plan' | 'pdf'
export type HelpKind = 'welcome' | 'shortcuts'

defineProps<{ exporting?: boolean }>()
const emit = defineEmits<{
  new: []
  open: []
  save: []
  sample: []
  export: [kind: ExportKind]
  help: [kind: HelpKind]
}>()

const exportItems: MenuItem[] = [
  {
    label: 'Picture of the 3D view',
    detail: 'PNG of what the 3D view shows now',
    run: () => emit('export', '3d'),
  },
  {
    label: 'Floor plan picture',
    detail: 'PNG of this floor, with sizes and a scale bar',
    run: () => emit('export', 'plan'),
  },
  {
    label: 'Floor plans for printing',
    detail: 'PDF with a page for each floor',
    run: () => emit('export', 'pdf'),
  },
]
const compact = useCompactLayout()
/** On a phone the file actions, exports and help share one menu. */
const compactItems: MenuItem[] = [
  { label: 'New', detail: 'Start an empty project', run: () => emit('new') },
  { label: 'Open…', detail: 'Open a .house.json file', run: () => emit('open') },
  { label: 'Save', detail: 'Download the project as a file', run: () => emit('save') },
  { label: 'Sample house', detail: 'A ready-made house to explore', run: () => emit('sample') },
  ...exportItems.map((i) => ({ ...i, label: `Export: ${i.label}` })),
  { label: 'Getting started', run: () => emit('help', 'welcome') },
]
const helpItems: MenuItem[] = [
  { label: 'Getting started', run: () => emit('help', 'welcome') },
  { label: 'Keyboard shortcuts', shortcut: '?', run: () => emit('help', 'shortcuts') },
]
</script>

<template>
  <header class="top-bar" :class="{ compact }">
    <div class="brand">
      <AppIcon name="house" :size="20" />
      <template v-if="!compact">
        <span class="app">House Designer</span>
        <span class="sep">/</span>
      </template>
      <span class="name">{{ project.project.name }}</span>
    </div>
    <SegmentedControl
      :value="editor.layout"
      :options="layouts"
      title="Layout (1, 2, 3)"
      @change="(v) => (editor.layout = v)"
    />
    <div v-if="!compact" class="group">
      <IconButton
        icon="file"
        label="New"
        hint="Start an empty project"
        show-label
        @click="$emit('new')"
      />
      <IconButton
        icon="folder"
        label="Open"
        shortcut="Ctrl+O"
        hint="Open a .house.json file"
        show-label
        @click="$emit('open')"
      />
      <IconButton
        icon="download"
        label="Save"
        shortcut="Ctrl+S"
        hint="Download the project as a .house.json file"
        show-label
        @click="$emit('save')"
      />
      <IconButton
        icon="sample"
        label="Sample house"
        hint="Open a ready-made house to explore"
        show-label
        @click="$emit('sample')"
      />
      <MenuButton
        icon="image"
        :label="exporting ? 'Exporting…' : 'Export'"
        hint="Pictures of the house and plans to print"
        :items="exportItems"
      />
    </div>
    <div class="group">
      <IconButton
        icon="undo"
        :label="project.undoLabel ? `Undo ${project.undoLabel}` : 'Undo'"
        shortcut="Ctrl+Z"
        :disabled="!project.canUndo"
        @click="project.undo()"
      />
      <IconButton
        icon="redo"
        :label="project.redoLabel ? `Redo ${project.redoLabel}` : 'Redo'"
        shortcut="Ctrl+Shift+Z"
        :disabled="!project.canRedo"
        @click="project.redo()"
      />
    </div>
    <MenuButton v-if="compact" icon="menu" label="Menu" :items="compactItems" />
    <MenuButton v-else icon="info" label="Help" :items="helpItems" />
  </header>
</template>

<style scoped>
.top-bar {
  display: flex;
  align-items: center;
  gap: 16px;
  height: 48px;
  padding: 0 12px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
}
.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-right: auto;
  min-width: 0;
}
.app {
  font-weight: 650;
}
.sep {
  color: var(--text-faint);
}
.name {
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.group {
  display: flex;
  gap: 2px;
}
.top-bar.compact {
  gap: 8px;
  padding: 0 8px;
}
</style>
