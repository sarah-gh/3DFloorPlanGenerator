<script setup lang="ts">
import { computed } from 'vue'
import { finishDisplayColor } from '@/core/materials/catalog'
import { resolveWallFinish } from '@/core/plan/wallSides'
import { usePlanStore } from '@/stores/plan'
import { useProjectStore } from '@/stores/project'
import { useSelectionStore } from '@/stores/selection'
import { pointsAttr } from '../svg'

const props = defineProps<{
  px: (pixels: number) => number
  showNodes: boolean
  /** Shows each wall face in its finish color, for painting. */
  paintView?: boolean
}>()

const plan = usePlanStore()
const project = useProjectStore()

/** Each wall split lengthwise into its two faces, with the color each face shows. */
const faces = computed(() => {
  if (!props.paintView) return []
  const settings = project.project.settings
  return [...plan.outlines.values()].flatMap((o) => {
    const wall = plan.level.walls[o.wallId]
    if (!wall) return []
    const sides = plan.sides.get(o.wallId)
    const [start, sRight, eRight, end, eLeft, sLeft] = o.polygon
    const color = (side: 'left' | 'right') =>
      finishDisplayColor(resolveWallFinish(wall, side, sides, settings))
    return [
      { key: `${o.wallId}:r`, points: [start!, sRight!, eRight!, end!], color: color('right') },
      { key: `${o.wallId}:l`, points: [end!, eLeft!, sLeft!, start!], color: color('left') },
    ]
  })
})
const selection = useSelectionStore()

const wallClass = (id: string) => ({
  selected: selection.isSelected('wall', id),
  hovered: selection.hover?.kind === 'wall' && selection.hover.id === id,
  half: plan.level.walls[id]?.kind === 'half',
  railing: plan.level.walls[id]?.kind === 'railing',
  fence: plan.level.walls[id]?.kind === 'fence',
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
    <polygon
      v-for="face in faces"
      :key="face.key"
      :points="pointsAttr(face.points)"
      class="face"
      :style="{ fill: face.color }"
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
.face {
  stroke: var(--wall);
  stroke-width: 0.5;
  vector-effect: non-scaling-stroke;
  pointer-events: none;
}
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
.wall.fence {
  fill: #a9865c;
  stroke: #7d5f3d;
  stroke-width: 1;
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
