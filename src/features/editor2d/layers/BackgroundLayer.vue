<script setup lang="ts">
/** The reference picture the user traces over. */
import { computed } from 'vue'
import { backgroundBounds } from '@/core/operations/background'
import { useProjectStore } from '@/stores/project'

const project = useProjectStore()
const bg = computed(() => project.project.background)
const bounds = computed(() => (bg.value ? backgroundBounds(bg.value) : null))
</script>

<template>
  <image
    v-if="bg && bounds"
    class="background"
    :href="bg.dataUrl"
    :x="bounds.x"
    :y="bounds.y"
    :width="bounds.width"
    :height="bounds.height"
    :opacity="bg.opacity"
    preserveAspectRatio="none"
  />
</template>

<style scoped>
.background {
  pointer-events: none;
}
</style>
