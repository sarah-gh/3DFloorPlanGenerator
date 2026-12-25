<script setup lang="ts">
import type { Overlay } from '../tools/types'
import { pointsAttr } from '../svg'

defineProps<{ overlay: Overlay; px: (pixels: number) => number }>()

/** Rough label width for the background pill (no text measuring needed). */
const pillWidth = (text: string, size: number) => text.length * size * 0.58 + size
</script>

<template>
  <g class="overlay">
    <polygon
      v-for="(p, i) in overlay.polygons"
      :key="`p${i}`"
      :points="pointsAttr(p.points)"
      :class="p.style"
    />
    <line
      v-for="(l, i) in overlay.lines"
      :key="`l${i}`"
      :x1="l.from.x"
      :y1="l.from.y"
      :x2="l.to.x"
      :y2="l.to.y"
      :class="l.style"
    />
    <g v-if="overlay.snap" class="snap" :class="overlay.snap.kind">
      <rect
        v-if="overlay.snap.kind === 'node'"
        :x="overlay.snap.point.x - px(5)"
        :y="overlay.snap.point.y - px(5)"
        :width="px(10)"
        :height="px(10)"
      />
      <circle v-else :cx="overlay.snap.point.x" :cy="overlay.snap.point.y" :r="px(4)" />
    </g>
    <g v-for="(label, i) in overlay.labels" :key="`t${i}`" class="label" :class="label.style">
      <rect
        :x="label.at.x - pillWidth(label.text, px(11)) / 2"
        :y="label.at.y - px(10)"
        :width="pillWidth(label.text, px(11))"
        :height="px(20)"
        :rx="px(6)"
      />
      <text :x="label.at.x" :y="label.at.y" :font-size="px(11)">{{ label.text }}</text>
    </g>
  </g>
</template>

<style scoped>
.overlay * {
  pointer-events: none;
  vector-effect: non-scaling-stroke;
}
line.preview {
  stroke: var(--accent);
  stroke-width: 2;
  stroke-dasharray: 6 4;
}
line.guide {
  stroke: var(--guide);
  stroke-width: 1;
  stroke-dasharray: 3 3;
}
line.measure {
  stroke: var(--measure);
  stroke-width: 2;
}
polygon.preview {
  fill: var(--accent);
  fill-opacity: 0.18;
  stroke: var(--accent);
  stroke-width: 1.5;
  stroke-dasharray: 6 4;
}
polygon.invalid {
  fill: var(--danger);
  fill-opacity: 0.2;
  stroke: var(--danger);
  stroke-width: 1.5;
}
polygon.marquee {
  fill: var(--accent);
  fill-opacity: 0.08;
  stroke: var(--accent);
  stroke-width: 1;
  stroke-dasharray: 4 3;
}
.snap rect,
.snap circle {
  fill: none;
  stroke: var(--accent);
  stroke-width: 1.5;
}
.snap.wall circle {
  stroke: var(--guide);
}
.snap.grid circle,
.snap.free circle {
  stroke: var(--text-muted);
  stroke-width: 1;
}
.label rect {
  fill: var(--text);
  opacity: 0.88;
}
.label.input rect {
  fill: var(--accent);
  opacity: 1;
}
.label text {
  fill: var(--surface);
  text-anchor: middle;
  dominant-baseline: central;
  font-weight: 600;
  user-select: none;
}
</style>
