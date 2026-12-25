<script setup lang="ts">
/**
 * A clean drawing of the active level for export: the plan's own layers at a fixed scale,
 * without grid, selection or tool overlays, with a title and a scale bar underneath.
 */
import { computed, ref } from 'vue'
import { formatArea, formatLength } from '@/core/units/length'
import AreasLayer from '@/features/editor2d/layers/AreasLayer.vue'
import DimensionsLayer from '@/features/editor2d/layers/DimensionsLayer.vue'
import FurnitureLayer from '@/features/editor2d/layers/FurnitureLayer.vue'
import OpeningsLayer from '@/features/editor2d/layers/OpeningsLayer.vue'
import RoomsLayer from '@/features/editor2d/layers/RoomsLayer.vue'
import StairsLayer from '@/features/editor2d/layers/StairsLayer.vue'
import WallsLayer from '@/features/editor2d/layers/WallsLayer.vue'
import { usePlanStore } from '@/stores/plan'
import { useProjectStore } from '@/stores/project'
import { levelBounds, scaleBarLength } from './planBounds'

/** The drawing's longer side, in pixels (before the export's pixel ratio). */
const props = withDefaults(defineProps<{ size?: number }>(), { size: 1600 })

const plan = usePlanStore()
const project = useProjectStore()
const svg = ref<SVGSVGElement | null>(null)

/** Height of the title strip under the plan, in pixels. */
const FOOTER = 64

const bounds = computed(
  () => levelBounds(plan.level) ?? { x: -300, y: -300, width: 600, height: 600 },
)
/** Centimeters per pixel. */
const scale = computed(() => Math.max(bounds.value.width, bounds.value.height) / props.size)
const width = computed(() => Math.round(bounds.value.width / scale.value))
const height = computed(() => Math.round(bounds.value.height / scale.value) + FOOTER)
const px = (pixels: number) => pixels * scale.value

const units = computed(() => project.project.settings.units)
const floorArea = computed(() => plan.rooms.reduce((sum, r) => sum + r.face.area, 0))
const bar = computed(() => scaleBarLength(bounds.value.width))
const title = computed(() => {
  const p = project.project
  return p.levelOrder.length > 1 ? `${p.name} · ${plan.level.name}` : p.name
})
const subtitle = computed(() =>
  floorArea.value > 0 ? `Floor area ${formatArea(floorArea.value, units.value)}` : '',
)

defineExpose({ svg, title, subtitle })
</script>

<template>
  <svg
    ref="svg"
    class="drawing"
    :width="width"
    :height="height"
    :viewBox="`0 0 ${width} ${height}`"
  >
    <rect :width="width" :height="height" fill="#ffffff" />
    <g :transform="`scale(${1 / scale}) translate(${-bounds.x} ${-bounds.y})`">
      <AreasLayer />
      <RoomsLayer :px="px" />
      <WallsLayer :px="px" :show-nodes="false" />
      <StairsLayer :px="px" />
      <OpeningsLayer />
      <FurnitureLayer :px="px" />
      <DimensionsLayer :px="px" />
    </g>
    <g :transform="`translate(24 ${height - FOOTER + 14})`" class="footer">
      <text x="0" y="16" class="title">{{ title }}</text>
      <text x="0" y="36" class="subtitle">{{ subtitle }}</text>
    </g>
    <g :transform="`translate(${width - 24 - bar / scale} ${height - FOOTER + 22})`" class="bar">
      <rect :width="bar / scale / 2" height="6" fill="#20242a" />
      <rect
        :x="bar / scale / 2"
        :width="bar / scale / 2"
        height="6"
        fill="#ffffff"
        stroke="#20242a"
      />
      <text x="0" y="22" class="tick">0</text>
      <text :x="bar / scale" y="22" class="tick end">{{ formatLength(bar, units) }}</text>
    </g>
  </svg>
</template>

<style scoped>
.drawing {
  font-family: var(--font);
}
.title {
  fill: #20242a;
  font-size: 16px;
  font-weight: 600;
}
.subtitle,
.tick {
  fill: #5d6873;
  font-size: 12px;
}
.end {
  text-anchor: end;
}
</style>
