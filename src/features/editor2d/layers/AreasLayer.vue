<script setup lang="ts">
/** Outdoor areas (lawns, patios, paths), drawn under the house in their surface color. */
import { finishDisplayColor } from '@/core/materials/catalog'
import { usePlanStore } from '@/stores/plan'
import { useSelectionStore } from '@/stores/selection'
import { pointsAttr } from '../svg'

const plan = usePlanStore()
const selection = useSelectionStore()
</script>

<template>
  <g>
    <polygon
      v-for="a in plan.level.areas"
      :key="a.id"
      :points="pointsAttr(a.points)"
      class="area"
      :class="{
        selected: selection.isSelected('area', a.id),
        hovered: selection.hover?.kind === 'area' && selection.hover.id === a.id,
      }"
      :style="{ fill: finishDisplayColor(a.finish) }"
    />
  </g>
</template>

<style scoped>
.area {
  fill-opacity: 0.85;
  stroke: rgb(46 50 56 / 25%);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}
.area.hovered {
  stroke: var(--accent);
  stroke-opacity: 0.6;
}
.area.selected {
  stroke: var(--accent);
  stroke-width: 2;
}
</style>
