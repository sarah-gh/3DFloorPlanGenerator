<script setup lang="ts">
import { computed } from 'vue'
import { formatLength } from '@/core/units/length'
import type { Vec2 } from '@/core/model/types'
import IconButton from '@/ui/IconButton.vue'
import { useEditorStore } from '@/stores/editor'
import { useProjectStore } from '@/stores/project'

const props = defineProps<{ hint: string; pointer: Vec2 | null; zoom: number }>()
defineEmits<{ zoomIn: []; zoomOut: []; fit: [] }>()

const editor = useEditorStore()
const project = useProjectStore()
const position = computed(() => {
  if (!props.pointer) return ''
  const u = project.project.settings.units
  return `${formatLength(props.pointer.x, u)}, ${formatLength(props.pointer.y, u)}`
})
</script>

<template>
  <footer class="status-bar">
    <span class="hint">{{ hint }}</span>
    <span class="position">{{ position }}</span>
    <div v-if="editor.layout !== '3d'" class="group">
      <IconButton
        icon="grid"
        label="Snap to grid"
        tooltip="top"
        shortcut="G"
        :active="editor.snap.grid"
        @click="editor.snap.grid = !editor.snap.grid"
      />
      <IconButton
        icon="magnet"
        label="Snap to corners and walls"
        tooltip="top"
        :active="editor.snap.objects"
        @click="editor.snap.objects = !editor.snap.objects"
      />
      <IconButton
        icon="ruler"
        label="Show dimensions"
        tooltip="top"
        :active="editor.showDimensions"
        @click="editor.showDimensions = !editor.showDimensions"
      />
    </div>
    <div v-if="editor.layout !== '3d'" class="group">
      <IconButton
        icon="minus"
        label="Zoom out"
        shortcut="-"
        tooltip="top"
        @click="$emit('zoomOut')"
      />
      <span class="zoom">{{ Math.round(zoom * 100) }}%</span>
      <IconButton icon="plus" label="Zoom in" shortcut="+" tooltip="top" @click="$emit('zoomIn')" />
      <IconButton icon="fit" label="Fit to plan" shortcut="F" tooltip="top" @click="$emit('fit')" />
    </div>
  </footer>
</template>

<style scoped>
.status-bar {
  display: flex;
  align-items: center;
  gap: 16px;
  height: 40px;
  padding: 0 8px 0 14px;
  background: var(--surface);
  border-top: 1px solid var(--border);
  color: var(--text-muted);
}
.hint {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.position {
  width: 150px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.group {
  display: flex;
  align-items: center;
  gap: 2px;
}
.group :deep(.icon-button) {
  min-width: 30px;
  height: 30px;
}
.zoom {
  width: 44px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
</style>
