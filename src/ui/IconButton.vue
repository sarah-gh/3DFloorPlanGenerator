<script setup lang="ts">
import AppIcon from './AppIcon.vue'
import type { IconName } from './icons'

defineProps<{
  icon: IconName
  label: string
  shortcut?: string
  active?: boolean
  disabled?: boolean
  showLabel?: boolean
}>()
defineEmits<{ click: [] }>()
</script>

<template>
  <button
    type="button"
    class="icon-button"
    :class="{ active, 'with-label': showLabel }"
    :disabled="disabled"
    :title="shortcut ? `${label} (${shortcut})` : label"
    :aria-label="label"
    :aria-pressed="active"
    @click="$emit('click')"
  >
    <AppIcon :name="icon" />
    <span v-if="showLabel" class="label">{{ label }}</span>
  </button>
</template>

<style scoped>
.icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 34px;
  height: 34px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--radius);
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
}
.icon-button:hover:not(:disabled) {
  background: var(--surface-3);
  color: var(--text);
}
.icon-button.active {
  background: var(--accent-soft);
  color: var(--accent);
}
.icon-button:disabled {
  opacity: 0.4;
  cursor: default;
}
.label {
  font-weight: 500;
}
</style>
