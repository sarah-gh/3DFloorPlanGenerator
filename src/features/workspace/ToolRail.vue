<script setup lang="ts">
/**
 * The build tools, in groups. Tools that need the plan switch a 3D-only layout to plan and
 * 3D side by side.
 */
import { computed } from 'vue'
import IconButton from '@/ui/IconButton.vue'
import { useEditorStore } from '@/stores/editor'
import { useCompactLayout } from '@/ui/useMediaQuery'
import { BUILD_TOOLS, type ToolEntry } from './buildTools'

const editor = useEditorStore()
/** On a phone the rail runs along the bottom of the screen and scrolls sideways. */
const compact = useCompactLayout()

const groups = computed(() => {
  const out: ToolEntry[][] = []
  for (const t of BUILD_TOOLS) {
    const last = out[out.length - 1]
    if (last && last[0]!.group === t.group) last.push(t)
    else out.push([t])
  }
  return out
})

function pick(t: ToolEntry) {
  if (!t.in3d && editor.layout === '3d') editor.layout = 'split'
  editor.tool = t.id
}
</script>

<template>
  <nav class="rail" :class="{ compact }" aria-label="Build tools">
    <template v-for="(group, i) in groups" :key="group[0]!.group">
      <span v-if="i > 0" class="divider" />
      <IconButton
        v-for="t in group"
        :key="t.id"
        :icon="t.icon"
        :label="t.label"
        :shortcut="t.key"
        :hint="!t.in3d && editor.layout === '3d' ? `${t.hint}. Opens the plan.` : t.hint"
        :tooltip="compact ? 'top' : 'right'"
        :active="editor.tool === t.id"
        @click="pick(t)"
      />
    </template>
  </nav>
</template>

<style scoped>
.rail.compact {
  flex-direction: row;
  padding: 4px 6px;
  border-right: 0;
  border-top: 1px solid var(--border);
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}
.rail.compact .divider {
  width: 1px;
  height: auto;
  margin: 6px 4px;
}
.rail.compact :deep(.icon-button) {
  width: 44px;
  height: 44px;
}
.rail {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 6px;
  background: var(--surface);
  border-right: 1px solid var(--border);
  overflow-y: auto;
}
.rail :deep(.icon-button) {
  width: 40px;
  height: 38px;
  flex-shrink: 0;
}
.divider {
  height: 1px;
  margin: 4px 6px;
  background: var(--border);
  flex-shrink: 0;
}
</style>
