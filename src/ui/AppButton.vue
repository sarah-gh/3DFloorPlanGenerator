<script setup lang="ts">
/** A plain text button, optionally with an icon. */
import AppIcon from './AppIcon.vue'
import type { IconName } from './icons'

withDefaults(
  defineProps<{
    label: string
    icon?: IconName
    variant?: 'default' | 'danger' | 'primary'
    pressed?: boolean
    disabled?: boolean
  }>(),
  { icon: undefined, variant: 'default', pressed: undefined, disabled: false },
)
const emit = defineEmits<{ click: [] }>()

function click(e: MouseEvent) {
  // Clicked with the mouse: let go of focus, so Space (pan) and Enter do not press it again.
  if (e.detail > 0) (e.currentTarget as HTMLElement).blur()
  emit('click')
}
</script>

<template>
  <button
    type="button"
    class="app-button"
    :class="variant"
    :aria-pressed="pressed"
    :disabled="disabled"
    @click="click"
  >
    <AppIcon v-if="icon" :name="icon" :size="16" />
    {{ label }}
  </button>
</template>

<style scoped>
.app-button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  cursor: pointer;
}
.app-button:hover:not(:disabled) {
  border-color: var(--accent);
}
.app-button[aria-pressed='true'] {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.app-button:disabled {
  opacity: 0.5;
  cursor: default;
}
.primary {
  height: 40px;
  padding: 0 16px;
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
  font-weight: 600;
}
.primary:hover:not(:disabled) {
  border-color: var(--accent);
  filter: brightness(1.05);
}
.danger {
  color: var(--danger);
}
.danger:hover:not(:disabled) {
  border-color: var(--danger);
}
</style>
