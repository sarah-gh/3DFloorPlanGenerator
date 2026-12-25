<script setup lang="ts">
import { computed } from 'vue'
import { formatLength } from '@/core/units/length'
import { add, distance, normalize, perpendicular, scale, sub } from '@/core/geometry/vec2'
import type { Vec2 } from '@/core/model/types'
import { usePlanStore } from '@/stores/plan'
import { useProjectStore } from '@/stores/project'
import { useSelectionStore } from '@/stores/selection'
import { readableAngle } from '../svg'

const props = defineProps<{ px: (pixels: number) => number }>()

const plan = usePlanStore()
const project = useProjectStore()
const selection = useSelectionStore()

interface Dimension {
  id: string
  at: Vec2
  angle: number
  text: string
  selected: boolean
}

/** One length label per wall, outside the building where there is an outside. */
const dimensions = computed<Dimension[]>(() => {
  const result: Dimension[] = []
  const minLength = props.px(36)
  for (const wall of Object.values(plan.level.walls)) {
    const outline = plan.outlines.get(wall.id)
    if (!outline) continue
    const len = distance(outline.start, outline.end)
    if (len < minLength) continue
    const dir = normalize(sub(outline.end, outline.start))
    const sides = plan.sides.get(wall.id)
    // Left normal; flip to the right face when the left face is inside a room and the right is not.
    const outward = sides?.left && !sides.right ? -1 : 1
    const n = scale(perpendicular(dir), outward)
    const mid = {
      x: (outline.start.x + outline.end.x) / 2,
      y: (outline.start.y + outline.end.y) / 2,
    }
    result.push({
      id: wall.id,
      at: add(mid, scale(n, wall.thickness / 2 + props.px(10))),
      angle: readableAngle(outline.start, outline.end),
      text: formatLength(len, project.project.settings.units),
      selected: selection.isSelected('wall', wall.id),
    })
  }
  return result
})
</script>

<template>
  <g class="dimensions">
    <text
      v-for="d in dimensions"
      :key="d.id"
      :x="d.at.x"
      :y="d.at.y"
      :font-size="px(10.5)"
      :transform="`rotate(${d.angle} ${d.at.x} ${d.at.y})`"
      :class="{ selected: d.selected }"
    >
      {{ d.text }}
    </text>
  </g>
</template>

<style scoped>
text {
  fill: var(--text-muted);
  text-anchor: middle;
  dominant-baseline: middle;
  pointer-events: none;
  user-select: none;
  paint-order: stroke;
  stroke: var(--surface);
  stroke-width: 3;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
}
text.selected {
  fill: var(--accent);
  font-weight: 600;
}
</style>
