<script setup lang="ts">
import { FINISHES } from '@/core/model/defaults'
import { finishDisplayColor } from '@/core/materials/catalog'
import { formatArea } from '@/core/units/length'
import { usePlanStore } from '@/stores/plan'
import { useProjectStore } from '@/stores/project'
import { useSelectionStore } from '@/stores/selection'
import { pointsAttr } from '../svg'

/** `paintView` shows floors in their full color, for painting. */
defineProps<{ px: (pixels: number) => number; paintView?: boolean }>()

const plan = usePlanStore()
const project = useProjectStore()
const selection = useSelectionStore()
</script>

<template>
  <g>
    <polygon
      v-for="room in plan.rooms"
      :key="room.id"
      :points="pointsAttr(room.face.polygon)"
      class="room"
      :class="{
        paint: paintView,
        selected: selection.isSelected('room', room.id),
        hovered: selection.hover?.kind === 'room' && selection.hover.id === room.id,
      }"
      :style="{ '--room-fill': finishDisplayColor(room.room?.floor ?? FINISHES.floor) }"
    />
    <g v-for="room in plan.rooms" :key="`label-${room.id}`" class="label">
      <text :x="room.labelPoint.x" :y="room.labelPoint.y" :font-size="px(13)" class="name">
        {{ room.room?.name ?? 'Room' }}
      </text>
      <text :x="room.labelPoint.x" :y="room.labelPoint.y + px(16)" :font-size="px(11)" class="area">
        {{ formatArea(room.face.area, project.project.settings.units) }}
      </text>
    </g>
  </g>
</template>

<style scoped>
.room {
  fill: var(--room-fill, var(--room-default));
  fill-opacity: 0.28;
  stroke: none;
}
.room.paint {
  fill-opacity: 0.85;
}
.room.hovered {
  fill-opacity: 0.4;
}
.room.selected {
  fill: var(--accent);
  fill-opacity: 0.18;
}
.label text {
  text-anchor: middle;
  pointer-events: none;
  user-select: none;
}
.name {
  fill: var(--text);
  font-weight: 600;
}
.area {
  fill: var(--text-muted);
}
</style>
