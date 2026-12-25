<script setup lang="ts">
import { computed } from 'vue'
import { openingFrame } from '@/core/plan/hitTest'
import { add, cross, perpendicular, scale, sub } from '@/core/geometry/vec2'
import type { Opening, Vec2 } from '@/core/model/types'
import { usePlanStore } from '@/stores/plan'
import { useSelectionStore } from '@/stores/selection'
import { pointsAttr } from '../svg'

const plan = usePlanStore()
const selection = useSelectionStore()

interface OpeningShape {
  opening: Opening
  /** Gap cut into the wall. */
  gap: Vec2[]
  /** Door: leaf line and swing arc. Window: frame lines. Arch: jamb lines. */
  lines: [Vec2, Vec2][]
  arc: string | null
}

function shape(opening: Opening): OpeningShape | null {
  const wall = plan.level.walls[opening.wallId]
  if (!wall) return null
  const { center, dir } = openingFrame(plan.level, opening)
  const n = perpendicular(dir)
  const halfW = scale(dir, opening.width / 2)
  const halfT = scale(n, wall.thickness / 2 + 0.5)
  const a = sub(center, halfW)
  const b = add(center, halfW)
  const gap = [add(a, halfT), add(b, halfT), sub(b, halfT), sub(a, halfT)]
  const lines: [Vec2, Vec2][] = []
  let arc: string | null = null

  if (opening.kind === 'door') {
    const hinge = opening.hingeSide === 'start' ? a : b
    const jamb = opening.hingeSide === 'start' ? b : a
    const swing = scale(n, opening.flipped ? -1 : 1)
    const leafEnd = add(hinge, scale(swing, opening.width))
    lines.push([hinge, leafEnd])
    const sweep = cross(sub(leafEnd, hinge), sub(jamb, hinge)) > 0 ? 1 : 0
    const r = opening.width
    arc = `M ${leafEnd.x} ${leafEnd.y} A ${r} ${r} 0 0 ${sweep} ${jamb.x} ${jamb.y}`
  } else if (opening.kind === 'window') {
    const q = scale(n, wall.thickness / 4)
    lines.push([add(a, q), add(b, q)], [sub(a, q), sub(b, q)], [a, b])
    lines.push([add(a, halfT), sub(a, halfT)], [add(b, halfT), sub(b, halfT)])
  } else {
    lines.push([add(a, halfT), sub(a, halfT)], [add(b, halfT), sub(b, halfT)])
  }
  return { opening, gap, lines, arc }
}

const shapes = computed(() =>
  Object.values(plan.level.openings)
    .map(shape)
    .filter((s): s is OpeningShape => s !== null),
)

const stateClass = (id: string) => ({
  selected: selection.isSelected('opening', id),
  hovered: selection.hover?.kind === 'opening' && selection.hover.id === id,
})
</script>

<template>
  <g>
    <g v-for="s in shapes" :key="s.opening.id" :class="[s.opening.kind, stateClass(s.opening.id)]">
      <polygon :points="pointsAttr(s.gap)" class="gap" />
      <line
        v-for="(l, i) in s.lines"
        :key="i"
        :x1="l[0].x"
        :y1="l[0].y"
        :x2="l[1].x"
        :y2="l[1].y"
        class="stroke"
      />
      <path v-if="s.arc" :d="s.arc" class="arc" />
    </g>
  </g>
</template>

<style scoped>
.gap {
  fill: var(--surface);
  stroke: none;
}
.selected .gap {
  fill: var(--accent-soft);
  stroke: var(--accent);
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
}
.hovered .gap {
  fill: var(--hover-soft);
}
.stroke,
.arc {
  fill: none;
  stroke: var(--wall);
  stroke-width: 1.25;
  vector-effect: non-scaling-stroke;
}
.window .stroke {
  stroke: var(--window);
}
.arc {
  stroke-dasharray: 3 3;
  stroke-width: 1;
}
.arch .stroke {
  stroke-dasharray: 2 2;
}
.selected .stroke,
.selected .arc {
  stroke: var(--accent);
  stroke-width: 1.75;
}
.selected.window .stroke {
  stroke: var(--accent);
}
</style>
