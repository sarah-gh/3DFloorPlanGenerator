<script setup lang="ts">
import { usePlanStore } from '@/stores/plan'
import { useSelectionStore } from '@/stores/selection'
import { pointsAttr } from '../svg'

defineProps<{ px: (pixels: number) => number; showNodes: boolean }>()

const plan = usePlanStore()
const selection = useSelectionStore()

const wallClass = (id: string) => ({
  selected: selection.isSelected('wall', id),
  hovered: selection.hover?.kind === 'wall' && selection.hover.id === id,
  half: plan.level.walls[id]?.kind === 'half',
  railing: plan.level.walls[id]?.kind === 'railing',
})
</script>

<template>
  <g>
    <polygon
      v-for="outline in plan.outlines.values()"
      :key="outline.wallId"
      :points="pointsAttr(outline.polygon)"
      class="wall"
      :class="wallClass(outline.wallId)"
    />
    <template v-for="node in plan.level.nodes" :key="node.id">
      <circle
        v-if="
          showNodes ||
          selection.isSelected('node', node.id) ||
          (selection.hover?.kind === 'node' && selection.hover.id === node.id)
        "
        :cx="node.position.x"
        :cy="node.position.y"
        :r="px(4)"
        class="node"
        :class="{
          selected: selection.isSelected('node', node.id),
          hovered: selection.hover?.kind === 'node' && selection.hover.id === node.id,
        }"
      />
    </template>
  </g>
</template>

<style scoped>
.wall {
  fill: var(--wall);
  stroke: var(--wall);
  stroke-width: 0.5;
  vector-effect: non-scaling-stroke;
  stroke-linejoin: round;
}
.wall.half {
  fill: var(--wall-half);
  stroke: var(--wall-half);
}
.wall.railing {
  fill: none;
  stroke: var(--wall);
  stroke-width: 1.5;
  stroke-dasharray: 4 3;
}
.wall.hovered {
  fill: var(--wall-hover);
  stroke: var(--wall-hover);
}
.wall.selected {
  fill: var(--accent);
  stroke: var(--accent);
}
.node {
  fill: var(--surface);
  stroke: var(--wall);
  stroke-width: 1.5;
  vector-effect: non-scaling-stroke;
}
.node.hovered {
  stroke: var(--accent);
}
.node.selected {
  fill: var(--accent);
  stroke: var(--accent);
}
</style>
