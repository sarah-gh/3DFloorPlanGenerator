<script setup lang="ts">
import AppIcon from '@/ui/AppIcon.vue'

defineProps<{ label: string }>()
defineEmits<{ click: [] }>()
</script>

<template>
  <button type="button" class="delete" @click="$emit('click')">
    <AppIcon name="trash" :size="16" />
    {{ label }}
  </button>
</template>

<style scoped>
.delete {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--danger);
  cursor: pointer;
}
.delete:hover {
  border-color: var(--danger);
}
</style>
