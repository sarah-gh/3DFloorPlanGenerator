<script setup lang="ts">
import { computed } from 'vue'
import type { Viewport } from '../viewport'

const props = defineProps<{ view: Viewport; gridSize: number }>()

/** Minor lines every grid step when they are far enough apart; major lines every meter. */
const minor = computed(() => {
  let step = props.gridSize
  while (step * props.view.scale < 8) step *= 5
  return step * props.view.scale
})
const major = computed(() => {
  let step = 100
  while (step * props.view.scale < 40) step *= 5
  return step * props.view.scale
})
const offset = computed(() => `translate(${props.view.offsetX} ${props.view.offsetY})`)
</script>

<template>
  <defs>
    <pattern
      id="grid-minor"
      :width="minor"
      :height="minor"
      patternUnits="userSpaceOnUse"
      :patternTransform="offset"
    >
      <path :d="`M ${minor} 0 L 0 0 0 ${minor}`" class="minor" />
    </pattern>
    <pattern
      id="grid-major"
      :width="major"
      :height="major"
      patternUnits="userSpaceOnUse"
      :patternTransform="offset"
    >
      <path :d="`M ${major} 0 L 0 0 0 ${major}`" class="major" />
    </pattern>
  </defs>
  <rect width="100%" height="100%" fill="url(#grid-minor)" />
  <rect width="100%" height="100%" fill="url(#grid-major)" />
</template>

<style scoped>
.minor {
  fill: none;
  stroke: var(--grid-minor);
  stroke-width: 1;
}
.major {
  fill: none;
  stroke: var(--grid-major);
  stroke-width: 1;
}
</style>
