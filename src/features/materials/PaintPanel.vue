<script setup lang="ts">
/** The brush while the Paint tool is active: material, color, recent finishes and tips. */
import { computed, ref, watch } from 'vue'
import { CATEGORY_LABELS, type MaterialDef, type SurfaceKind } from '@/core/materials/catalog'
import type { PaintTarget } from '@/core/operations/paint'
import { useEditorStore } from '@/stores/editor'
import { usePaintStore } from '@/stores/paint'
import SegmentedControl from '@/ui/SegmentedControl.vue'
import AppButton from '@/ui/AppButton.vue'
import ColorPalette from './ColorPalette.vue'
import MaterialGrid from './MaterialGrid.vue'
import MaterialSwatch from './MaterialSwatch.vue'

const brush = usePaintStore()
const editor = useEditorStore()

type Tab = Exclude<SurfaceKind, 'ceiling'>
const tabs: { value: Tab; label: string }[] = [
  { value: 'wall', label: 'Walls' },
  { value: 'floor', label: 'Floors' },
  { value: 'roof', label: 'Roof' },
  { value: 'ground', label: 'Outdoor' },
]
const tab = ref<Tab>(brush.material.surfaces.includes('wall') ? 'wall' : 'floor')

// Hovering a surface the brush cannot paint opens that surface's materials.
watch(
  () => brush.blocked,
  (blocked) => {
    if (blocked && blocked !== 'ceiling') tab.value = blocked
  },
)

const TARGET_LABELS: Record<PaintTarget['kind'], string> = {
  'wall-face': 'wall',
  'room-walls': 'room',
  floor: 'floor',
  ceiling: 'ceiling',
  roof: 'roof',
  area: 'outdoor area',
  stair: 'staircase',
}
const hovered = computed(() => (brush.target ? TARGET_LABELS[brush.target.kind] : null))

function selectMaterial(m: MaterialDef) {
  const keep = m.colorable && brush.material.colorable
  brush.setFinish({ materialId: m.id, color: keep ? brush.finish.color : m.defaultColor })
}
</script>

<template>
  <div class="paint">
    <section class="brush">
      <MaterialSwatch :finish="brush.finish" :size="48" />
      <div class="info">
        <strong>{{ brush.material.name }}</strong>
        <span class="muted">
          {{ CATEGORY_LABELS[brush.material.category] }} ·
          {{ brush.material.surfaces.filter((s) => s !== 'ceiling').join(', ') }}
        </span>
      </div>
      <AppButton label="Done" @click="editor.tool = 'select'" />
    </section>

    <section v-if="brush.recent.length" class="block">
      <h3>Recent</h3>
      <div class="recent">
        <button
          v-for="(f, i) in brush.recent"
          :key="i"
          type="button"
          class="recent-item"
          :aria-label="`Use recent finish ${i + 1}`"
          @click="brush.setFinish(f)"
        >
          <MaterialSwatch :finish="f" :size="28" />
        </button>
      </div>
    </section>

    <section class="block">
      <ColorPalette
        :value="brush.finish.color"
        :tint="!brush.material.colorable"
        @change="(c) => brush.setFinish({ ...brush.finish, color: c })"
      />
    </section>

    <section class="block">
      <SegmentedControl :value="tab" :options="tabs" @change="(v) => (tab = v)" />
      <MaterialGrid
        class="grid"
        :surface="tab"
        :selected-id="brush.finish.materialId"
        :color="brush.finish.color"
        @select="selectMaterial"
      />
    </section>

    <section class="block tips">
      <p v-if="brush.blocked" class="warn">
        {{ brush.material.name }} can't go on {{ brush.blocked }}s. Pick a
        {{ brush.blocked }} material below.
      </p>
      <p v-else-if="hovered" class="muted">Click to paint this {{ hovered }}.</p>
      <ul>
        <li><kbd>Click</kbd> a wall face, floor, roof, staircase or outdoor area to paint it</li>
        <li><kbd>Shift</kbd> + click paints every wall of the room</li>
        <li><kbd>Alt</kbd> + click picks up a finish</li>
        <li><kbd>Esc</kbd> stops painting</li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.brush {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--border);
}
.info {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.muted {
  color: var(--text-muted);
  font-size: 12px;
}
.block {
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
}
h3 {
  margin: 0 0 8px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-muted);
}
.recent {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.recent-item {
  padding: 2px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: none;
  cursor: pointer;
}
.recent-item:hover {
  border-color: var(--accent);
}
.grid {
  margin-top: 10px;
}
.tips ul {
  margin: 6px 0 0;
  padding-left: 16px;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.7;
}
.tips p {
  margin: 0;
}
.warn {
  color: var(--danger);
  font-size: 12px;
}
kbd {
  padding: 0 4px;
  border: 1px solid var(--border);
  border-radius: 3px;
  background: var(--surface);
  font: inherit;
  font-size: 11px;
}
</style>
