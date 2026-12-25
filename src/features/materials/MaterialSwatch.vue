<script setup lang="ts">
/** A small square showing a finish: its texture, colored or tinted as it will render. */
import { computed } from 'vue'
import { finishDisplayColor, getMaterial } from '@/core/materials/catalog'
import type { SurfaceFinish } from '@/core/model/types'
import { textureUrl } from './textures'

const props = withDefaults(defineProps<{ finish: SurfaceFinish; size?: number }>(), { size: 40 })

const style = computed(() => {
  const m = getMaterial(props.finish.materialId)
  const url = textureUrl(m, 'color')
  const base = { width: `${props.size}px`, height: `${props.size}px` }
  // Colorable materials render as their color (the texture is only relief).
  if (!url || m.colorable) return { ...base, backgroundColor: finishDisplayColor(props.finish) }
  // Natural materials: the color is a tint over the texture.
  return {
    ...base,
    backgroundColor: props.finish.color,
    backgroundImage: `url("${url}")`,
    backgroundBlendMode: 'multiply',
  }
})
</script>

<template>
  <span class="swatch" :style="style" />
</template>

<style scoped>
.swatch {
  display: inline-block;
  flex: none;
  border-radius: 6px;
  background-size: 200%;
  background-position: center;
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 12%);
}
</style>
