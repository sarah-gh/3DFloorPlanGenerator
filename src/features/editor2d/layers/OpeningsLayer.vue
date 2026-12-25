<script setup lang="ts">
import { computed } from 'vue'
import { openingFrame } from '@/core/plan/hitTest'
import { add, cross, lerp, perpendicular, scale, sub } from '@/core/geometry/vec2'
import { getOpeningStyle } from '@/core/openings/styles'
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
  /** Door: leaf lines and swing arcs. Window: frame lines. Arch: jamb lines. */
  lines: [Vec2, Vec2][]
  arcs: string[]
}

/** A door leaf hinged at `hinge`, closing onto `jamb`, swinging toward `swing`. */
function leaf(hinge: Vec2, jamb: Vec2, swing: Vec2, width: number) {
  const leafEnd = add(hinge, scale(swing, width))
  const sweep = cross(sub(leafEnd, hinge), sub(jamb, hinge)) > 0 ? 1 : 0
  return {
    line: [hinge, leafEnd] as [Vec2, Vec2],
    arc: `M ${leafEnd.x} ${leafEnd.y} A ${width} ${width} 0 0 ${sweep} ${jamb.x} ${jamb.y}`,
  }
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
  const arcs: string[] = []
  const style = getOpeningStyle(opening.catalogId, opening.kind).id
  const jambs = () => lines.push([add(a, halfT), sub(a, halfT)], [add(b, halfT), sub(b, halfT)])
  /** Two panels side by side, one in front of the other, overlapping in the middle. */
  const sliding = () => {
    const q = scale(n, wall.thickness / 6)
    lines.push([add(a, q), add(lerp(a, b, 0.55), q)], [sub(lerp(a, b, 0.45), q), sub(b, q)])
  }

  if (opening.kind === 'door') {
    const swing = scale(n, opening.flipped ? -1 : 1)
    if (style === 'door-sliding') {
      sliding()
      jambs()
    } else if (style === 'door-barn') {
      // A leaf hung in front of the wall, a little wider than the gap.
      const face = scale(swing, wall.thickness / 2 + 4)
      const over = scale(dir, 4)
      lines.push([add(sub(a, over), face), add(add(b, over), face)])
      jambs()
    } else if (style === 'door-sidelights') {
      // A narrower leaf between two fixed glass panels.
      const leafW = Math.min(95, (opening.width - 10) * 0.6)
      const t = (1 - leafW / opening.width) / 2
      const la = lerp(a, b, t)
      const lb = lerp(a, b, 1 - t)
      const hinge = opening.hingeSide === 'start' ? la : lb
      const jamb = opening.hingeSide === 'start' ? lb : la
      const l = leaf(hinge, jamb, swing, leafW)
      lines.push(l.line, [a, la], [lb, b])
      arcs.push(l.arc)
      jambs()
    } else if (style === 'door-double') {
      const mid = lerp(a, b, 0.5)
      for (const l of [
        leaf(a, mid, swing, opening.width / 2),
        leaf(b, mid, swing, opening.width / 2),
      ]) {
        lines.push(l.line)
        arcs.push(l.arc)
      }
    } else {
      const hinge = opening.hingeSide === 'start' ? a : b
      const jamb = opening.hingeSide === 'start' ? b : a
      const l = leaf(hinge, jamb, swing, opening.width)
      lines.push(l.line)
      arcs.push(l.arc)
    }
  } else if (opening.kind === 'window') {
    if (style === 'window-sliding') {
      sliding()
    } else {
      const q = scale(n, wall.thickness / 4)
      lines.push([add(a, q), add(b, q)], [sub(a, q), sub(b, q)], [a, b])
    }
    jambs()
  } else {
    jambs()
  }
  return { opening, gap, lines, arcs }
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
      <path v-for="(d, i) in s.arcs" :key="`arc${i}`" :d="d" class="arc" />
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
