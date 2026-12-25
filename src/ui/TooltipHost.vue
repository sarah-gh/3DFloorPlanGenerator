<script setup lang="ts">
/** Draws the shared tooltip (see tooltip.ts) next to its control. Mount once. */
import { computed } from 'vue'
import { tooltip } from './tooltip'

const GAP = 8

const style = computed(() => {
  const r = tooltip.rect
  const side = tooltip.content?.side ?? 'bottom'
  if (!r) return {}
  const midX = (r.left + r.right) / 2
  const midY = (r.top + r.bottom) / 2
  switch (side) {
    case 'right':
      return { left: `${r.right + GAP}px`, top: `${midY}px`, transform: 'translateY(-50%)' }
    case 'left':
      return {
        left: `${r.left - GAP}px`,
        top: `${midY}px`,
        transform: 'translate(-100%, -50%)',
      }
    case 'top':
      return { left: `${midX}px`, top: `${r.top - GAP}px`, transform: 'translate(-50%, -100%)' }
    default:
      return { left: `${midX}px`, top: `${r.bottom + GAP}px`, transform: 'translateX(-50%)' }
  }
})
</script>

<template>
  <div v-if="tooltip.content" class="tooltip" role="tooltip" :style="style">
    <div class="title">
      <span>{{ tooltip.content.label }}</span>
      <kbd v-if="tooltip.content.shortcut">{{ tooltip.content.shortcut }}</kbd>
    </div>
    <div v-if="tooltip.content.detail" class="detail">{{ tooltip.content.detail }}</div>
  </div>
</template>

<style scoped>
.tooltip {
  position: fixed;
  z-index: 1000;
  max-width: 260px;
  padding: 6px 9px;
  border-radius: 6px;
  background: #1f2430;
  color: #fff;
  font-size: 12px;
  line-height: 1.35;
  pointer-events: none;
  box-shadow: 0 4px 14px rgb(0 0 0 / 0.18);
  white-space: nowrap;
}
.title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}
kbd {
  padding: 0 5px;
  border: 1px solid rgb(255 255 255 / 0.3);
  border-radius: 4px;
  font: inherit;
  font-size: 11px;
  font-weight: 500;
  color: rgb(255 255 255 / 0.85);
}
.detail {
  margin-top: 2px;
  color: rgb(255 255 255 / 0.75);
  white-space: normal;
}
</style>
