<script setup lang="ts">
import IconButton from '@/ui/IconButton.vue'
import { useEditorStore } from '@/stores/editor'
import { BUILD_TOOLS } from './buildTools'

const editor = useEditorStore()
</script>

<template>
  <nav class="rail" aria-label="Build tools">
    <IconButton
      v-for="t in BUILD_TOOLS"
      :key="t.id"
      :icon="t.icon"
      :label="t.label"
      :shortcut="t.key"
      :active="editor.tool === t.id"
      @click="editor.tool = t.id"
    />
  </nav>
</template>

<style scoped>
.rail {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 6px;
  background: var(--surface);
  border-right: 1px solid var(--border);
}
.rail :deep(.icon-button) {
  width: 40px;
  height: 40px;
}
</style>
