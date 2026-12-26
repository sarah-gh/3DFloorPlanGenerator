<script setup lang="ts">
/**
 * Switches the floor being edited, and adds floors. Floors above the active one are hidden
 * in 3D, as in life-simulation build modes; the floor below shows faintly in the plan.
 */
import { computed, ref } from 'vue'
import { addLevelAbove } from '@/core/operations/levels'
import { useEditorStore } from '@/stores/editor'
import { useProjectStore } from '@/stores/project'
import IconButton from '@/ui/IconButton.vue'

const project = useProjectStore()
const editor = useEditorStore()
const menuOpen = ref(false)

const order = computed(() => project.project.levelOrder)
const index = computed(() => order.value.indexOf(editor.activeLevelId))
const name = computed(() => project.project.levels[editor.activeLevelId]?.name ?? '')

function go(step: number) {
  const next = order.value[index.value + step]
  if (next) editor.activeLevelId = next
}

/** Adds a floor on top of the house and switches to it. */
function addFloor(copyOuterWalls: boolean) {
  menuOpen.value = false
  const top = order.value[order.value.length - 1]!
  let id = ''
  project.change('Add floor', (d) => {
    id = addLevelAbove(d, top, { copyOuterWalls })
  })
  if (id) editor.activeLevelId = id
}

defineExpose({ go })
import { useCompactLayout } from '@/ui/useMediaQuery'
/** On a phone only the + shows, to leave room for the Done button. */
const compact = useCompactLayout()
</script>

<template>
  <div class="levels" role="group" aria-label="Floors">
    <IconButton
      icon="down"
      label="Floor below (Page Down)"
      :disabled="index <= 0"
      @click="go(-1)"
    />
    <span class="name" :title="`${index + 1} of ${order.length}`">
      {{ name }}
      <small v-if="order.length > 1">{{ index + 1 }}/{{ order.length }}</small>
    </span>
    <IconButton
      icon="up"
      label="Floor above (Page Up)"
      :disabled="index >= order.length - 1"
      @click="go(1)"
    />
    <span class="divider" />
    <div class="add">
      <IconButton
        icon="plus"
        label="Add floor"
        :show-label="!compact"
        :active="menuOpen"
        @click="menuOpen = !menuOpen"
      />
      <div v-if="menuOpen" class="menu" role="menu">
        <button type="button" role="menuitem" @click="addFloor(true)">
          <strong>Same outside walls</strong>
          <span>Copies the outer walls of the top floor</span>
        </button>
        <button type="button" role="menuitem" @click="addFloor(false)">
          <strong>Empty floor</strong>
          <span>Draw the walls yourself</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.levels {
  position: absolute;
  left: 12px;
  bottom: 34px;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 6px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
}
.name {
  min-width: 96px;
  padding: 0 4px;
  font-weight: 600;
  text-align: center;
  white-space: nowrap;
}
.name small {
  margin-left: 4px;
  color: var(--text-faint);
  font-weight: 400;
}
.divider {
  width: 1px;
  height: 20px;
  background: var(--border);
}
.add {
  position: relative;
}
.menu {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 0;
  display: flex;
  flex-direction: column;
  width: 240px;
  padding: 4px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow-lg);
}
.menu button {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border: none;
  border-radius: var(--radius);
  background: none;
  color: var(--text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.menu button:hover {
  background: var(--hover-soft);
}
.menu span {
  color: var(--text-muted);
  font-size: 12px;
}
</style>
