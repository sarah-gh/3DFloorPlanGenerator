<script setup lang="ts">
/**
 * Stairs: each flight with its treads and an arrow pointing up. Flights from the floor below
 * show here as a dashed opening marked "Down", since they arrive through this floor.
 */
import { computed } from 'vue'
import type { Stair, Vec2 } from '@/core/model/types'
import { stairLayout } from '@/core/operations/stairs'
import { storeyHeight } from '@/core/operations/levels'
import { usePlanStore } from '@/stores/plan'
import { useProjectStore } from '@/stores/project'
import { useSelectionStore } from '@/stores/selection'
import { pointsAttr } from '../svg'

defineProps<{ px: (screenPixels: number) => number }>()

const plan = usePlanStore()
const project = useProjectStore()
const selection = useSelectionStore()

interface Flight {
  id: string
  outline: Vec2[]
  steps: Vec2[][]
  path: Vec2[]
  /** Where the "Down" label goes on the floor above: the top of the climb. */
  top: Vec2
}

function flight(stair: Stair, rise: number): Flight {
  const layout = stairLayout(stair, rise)
  return {
    id: stair.id,
    outline: layout.footprint,
    steps: layout.treads.map((t) => t.quad),
    path: layout.path,
    top: layout.path.at(-1)!,
  }
}

const flights = computed(() => Object.values(plan.level.stairs).map((s) => flight(s, plan.rise)))
const arriving = computed(() => {
  const below = plan.below
  if (!below) return []
  const rise = storeyHeight(project.project, below.id)
  return Object.values(below.stairs).map((s) => flight(s, rise))
})
const stateClass = (id: string) => ({
  selected: selection.isSelected('stair', id),
  hovered: selection.hover?.kind === 'stair' && selection.hover.id === id,
})
</script>

<template>
  <g>
    <g v-for="f in arriving" :key="`down-${f.id}`" class="arriving">
      <polygon :points="pointsAttr(f.outline)" class="hole" />
      <text :x="f.top.x" :y="f.top.y" :font-size="px(11)" text-anchor="middle">Down</text>
    </g>
    <g v-for="f in flights" :key="f.id" class="flight" :class="stateClass(f.id)">
      <polygon :points="pointsAttr(f.outline)" class="outline" />
      <polygon v-for="(q, i) in f.steps" :key="i" :points="pointsAttr(q)" class="tread" />
      <polyline :points="pointsAttr(f.path)" class="arrow" marker-end="url(#stair-arrow)" />
    </g>
    <defs>
      <marker
        id="stair-arrow"
        viewBox="0 0 10 10"
        refX="8"
        refY="5"
        markerWidth="7"
        markerHeight="7"
        orient="auto-start-reverse"
      >
        <path d="M0 0 L10 5 L0 10 z" fill="#2e3238" />
      </marker>
    </defs>
  </g>
</template>

<style scoped>
.flight {
  pointer-events: none;
}
.outline {
  fill: #efe6d6;
  stroke: var(--wall);
  stroke-width: 1.25;
  vector-effect: non-scaling-stroke;
}
.tread {
  fill: none;
  stroke: var(--wall);
  stroke-width: 0.75;
  vector-effect: non-scaling-stroke;
}
.arrow {
  fill: none;
  stroke: var(--wall);
  stroke-width: 1.25;
  vector-effect: non-scaling-stroke;
}
.hovered .outline {
  stroke: var(--accent);
}
.selected .outline {
  fill: var(--accent-soft);
  stroke: var(--accent);
  stroke-width: 2;
}
.arriving {
  pointer-events: none;
}
.hole {
  fill: var(--canvas);
  stroke: var(--wall);
  stroke-width: 1;
  stroke-dasharray: 5 4;
  vector-effect: non-scaling-stroke;
}
text {
  fill: var(--text-muted);
}
</style>
