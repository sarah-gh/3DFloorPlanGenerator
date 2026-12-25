<script setup lang="ts">
/**
 * A compact finish editor for the inspector: shows the finish, and opens in place to choose
 * a material and a color.
 */
import { computed, ref } from 'vue'
import { getMaterial, NATURAL, type MaterialDef, type SurfaceKind } from '@/core/materials/catalog'
import type { SurfaceFinish } from '@/core/model/types'
import ColorPalette from './ColorPalette.vue'
import MaterialGrid from './MaterialGrid.vue'
import MaterialSwatch from './MaterialSwatch.vue'

const props = defineProps<{ finish: SurfaceFinish; surface: SurfaceKind; label: string }>()
const emit = defineEmits<{ change: [finish: SurfaceFinish] }>()

const open = ref(false)
const material = computed(() => getMaterial(props.finish.materialId))

/** Switching material keeps the color when both are colorable; otherwise starts fresh. */
function selectMaterial(m: MaterialDef) {
  const keep = m.colorable && material.value.colorable
  emit('change', { materialId: m.id, color: keep ? props.finish.color : m.defaultColor })
}
</script>

<template>
  <div class="picker">
    <button
      type="button"
      class="current"
      :aria-expanded="open"
      :aria-label="`${label}: ${material.name}`"
      @click="open = !open"
    >
      <MaterialSwatch :finish="finish" :size="26" />
      <span class="name">{{ material.name }}</span>
      <span v-if="material.colorable || finish.color !== NATURAL" class="hex">{{
        finish.color
      }}</span>
      <span class="chevron" :class="{ open }">▾</span>
    </button>
    <div v-if="open" class="panel">
      <MaterialGrid
        :surface="surface"
        :selected-id="material.id"
        :color="finish.color"
        @select="selectMaterial"
      />
      <ColorPalette
        :value="finish.color"
        :tint="!material.colorable"
        @change="(c) => emit('change', { materialId: material.id, color: c })"
      />
    </div>
  </div>
</template>

<style scoped>
.picker {
  width: 100%;
}
.current {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 34px;
  padding: 0 8px 0 4px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  cursor: pointer;
  text-align: left;
}
.current:hover {
  border-color: var(--accent);
}
.name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hex {
  color: var(--text-muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.chevron {
  color: var(--text-faint);
  transition: transform 0.15s;
}
.chevron.open {
  transform: rotate(180deg);
}
.panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 8px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-2);
}
</style>
