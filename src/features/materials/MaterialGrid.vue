<script setup lang="ts">
/** The materials for one kind of surface, grouped by category, as clickable swatches. */
import { computed } from 'vue'
import {
  CATEGORY_LABELS,
  materialsFor,
  type MaterialCategory,
  type MaterialDef,
  type SurfaceKind,
} from '@/core/materials/catalog'
import MaterialSwatch from './MaterialSwatch.vue'

const props = defineProps<{ surface: SurfaceKind; selectedId: string; color: string }>()
const emit = defineEmits<{ select: [material: MaterialDef] }>()

const groups = computed(() => {
  const map = new Map<MaterialCategory, MaterialDef[]>()
  for (const m of materialsFor(props.surface)) {
    const list = map.get(m.category) ?? []
    list.push(m)
    map.set(m.category, list)
  }
  return [...map.entries()].map(([category, materials]) => ({
    label: CATEGORY_LABELS[category],
    materials,
  }))
})

/** Show colorable materials in the brush color, so the grid previews the result. */
const shown = (m: MaterialDef) => ({
  materialId: m.id,
  color: m.colorable ? (m.id === props.selectedId ? props.color : m.defaultColor) : m.defaultColor,
})
</script>

<template>
  <div class="groups">
    <div v-for="g in groups" :key="g.label" class="group">
      <div class="label">{{ g.label }}</div>
      <div class="items">
        <button
          v-for="m in g.materials"
          :key="m.id"
          type="button"
          class="item"
          :class="{ selected: m.id === selectedId }"
          :title="m.name"
          :aria-label="m.name"
          :aria-pressed="m.id === selectedId"
          @click="emit('select', m)"
        >
          <MaterialSwatch :finish="shown(m)" :size="44" />
          <span class="name">{{ m.name }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.groups {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.label {
  margin-bottom: 4px;
  color: var(--text-muted);
  font-size: 11px;
}
.items {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
}
.item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 4px 2px;
  border: 1px solid transparent;
  border-radius: var(--radius);
  background: none;
  cursor: pointer;
}
.item:hover {
  background: var(--surface-3);
}
.item.selected {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.name {
  width: 100%;
  overflow: hidden;
  font-size: 10.5px;
  line-height: 1.2;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
