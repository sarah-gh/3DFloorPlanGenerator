<script setup lang="ts">
/**
 * Furniture on the plan: each item's top-view picture, turned to its rotation.
 * Lower items are drawn first so a vase shows on its table, and of items at one height the
 * bigger first, so a table shows on top of its rug; ceiling lights come last, faint, since
 * they hang above everything. The item in hand is drawn as a ghost.
 */
import { computed } from 'vue'
import { footprintSize, getFurniture } from '@/core/furniture/catalog'
import type { FurnitureItem } from '@/core/model/types'
import { useFurnitureStore } from '@/stores/furniture'
import { usePlanStore } from '@/stores/plan'
import { useSelectionStore } from '@/stores/selection'
import { planUrl } from '@/features/furniture/assets'

defineProps<{ px: (screenPixels: number) => number }>()

const plan = usePlanStore()
const selection = useSelectionStore()
const hand = useFurnitureStore()

interface Shape {
  id: string
  catalogId: string
  transform: string
  width: number
  depth: number
  elevation: number
  ceiling: boolean
}

const shape = (
  item: Pick<FurnitureItem, 'id' | 'catalogId' | 'position' | 'rotation' | 'elevation'>,
): Shape => {
  const { width, depth } = footprintSize(item.catalogId)
  return {
    id: item.id,
    catalogId: item.catalogId,
    transform: `translate(${item.position.x} ${item.position.y}) rotate(${item.rotation})`,
    width,
    depth,
    elevation: item.elevation,
    ceiling: getFurniture(item.catalogId)?.placement === 'ceiling',
  }
}

const shapes = computed(() =>
  Object.values(plan.level.furniture)
    .map(shape)
    .sort(
      (a, b) =>
        Number(a.ceiling) - Number(b.ceiling) ||
        a.elevation - b.elevation ||
        b.width * b.depth - a.width * a.depth,
    ),
)

const ghost = computed(() => {
  const g = hand.ghost
  return g ? { ...shape({ ...g, id: 'ghost' }), blocked: g.blocked } : null
})

const stateClass = (s: Shape) => ({
  ceiling: s.ceiling,
  selected: selection.isSelected('furniture', s.id),
  hovered: selection.hover?.kind === 'furniture' && selection.hover.id === s.id,
})
</script>

<template>
  <g>
    <g v-for="s in shapes" :key="s.id" :transform="s.transform" :class="['item', stateClass(s)]">
      <image
        :href="planUrl(s.catalogId)"
        :x="-s.width / 2"
        :y="-s.depth / 2"
        :width="s.width"
        :height="s.depth"
        preserveAspectRatio="none"
      />
      <rect
        class="outline"
        :x="-s.width / 2"
        :y="-s.depth / 2"
        :width="s.width"
        :height="s.depth"
        :rx="px(2)"
      />
      <!-- A tick on the front edge, so the facing direction reads at a glance. -->
      <line class="front" :x1="0" :y1="s.depth / 2 - px(5)" :x2="0" :y2="s.depth / 2" />
    </g>
    <g
      v-if="ghost"
      :transform="ghost.transform"
      class="item ghost"
      :class="{ blocked: ghost.blocked }"
    >
      <image
        :href="planUrl(ghost.catalogId)"
        :x="-ghost.width / 2"
        :y="-ghost.depth / 2"
        :width="ghost.width"
        :height="ghost.depth"
        preserveAspectRatio="none"
      />
    </g>
  </g>
</template>

<style scoped>
.item {
  pointer-events: none;
}
.outline {
  fill: none;
  stroke: rgb(46 50 56 / 35%);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}
.front {
  stroke: rgb(46 50 56 / 45%);
  stroke-width: 1.5;
  vector-effect: non-scaling-stroke;
}
.ceiling {
  opacity: 0.45;
}
.ceiling .outline {
  stroke-dasharray: 4 3;
}
.hovered .outline {
  stroke: var(--accent);
  stroke-opacity: 0.6;
}
.selected .outline {
  fill: rgb(47 111 222 / 12%);
  stroke: var(--accent);
  stroke-width: 2;
}
.selected .front {
  stroke: var(--accent);
}
.ghost {
  opacity: 0.75;
}
.ghost.blocked {
  opacity: 0.5;
}
</style>
