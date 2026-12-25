<script setup lang="ts">
import AppIcon from '@/ui/AppIcon.vue'
import IconButton from '@/ui/IconButton.vue'
import SegmentedControl from '@/ui/SegmentedControl.vue'
import { useEditorStore, type ViewLayout } from '@/stores/editor'
import { useProjectStore } from '@/stores/project'

const project = useProjectStore()
const editor = useEditorStore()
const layouts: { value: ViewLayout; label: string }[] = [
  { value: '2d', label: 'Plan' },
  { value: 'split', label: 'Split' },
  { value: '3d', label: '3D' },
]
defineEmits<{ new: []; open: []; save: []; sample: [] }>()
</script>

<template>
  <header class="top-bar">
    <div class="brand">
      <AppIcon name="house" :size="20" />
      <span class="app">House Designer</span>
      <span class="sep">/</span>
      <span class="name">{{ project.project.name }}</span>
    </div>
    <SegmentedControl
      :value="editor.layout"
      :options="layouts"
      title="Layout (1, 2, 3)"
      @change="(v) => (editor.layout = v)"
    />
    <div class="group">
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
</style>
