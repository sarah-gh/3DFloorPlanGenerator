<script setup lang="ts">
import OverlayHost from '@/ui/OverlayHost.vue'
import TooltipHost from '@/ui/TooltipHost.vue'
</script>

<template>
  <router-view />
  <OverlayHost />
  <TooltipHost />
</template>
