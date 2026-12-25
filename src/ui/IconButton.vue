<script setup lang="ts">
import AppIcon from './AppIcon.vue'
import type { IconName } from './icons'
import { hideTooltip, showTooltip, type TooltipSide } from './tooltip'

const props = withDefaults(
  defineProps<{
    icon: IconName
    label: string
    shortcut?: string
    /** One line on what it does, shown in the tooltip. */
    hint?: string
    active?: boolean
    disabled?: boolean
    showLabel?: boolean
    /** Which side the tooltip opens on. */
    tooltip?: TooltipSide
  }>(),
  { shortcut: undefined, hint: undefined, tooltip: 'bottom' },
)
const emit = defineEmits<{ click: [] }>()

function show(e: Event) {
  // A visible label says enough, unless there is more to tell.
  if (props.showLabel && !props.shortcut && !props.hint) return
  showTooltip(e.currentTarget as Element, {
    label: props.label,
    shortcut: props.shortcut,
    detail: props.hint,
    side: props.tooltip,
  })
}

function click(e: MouseEvent) {
  // Clicked with the mouse: let go of focus, so Space (pan) and Enter do not press it again.
  if (e.detail > 0) (e.currentTarget as HTMLElement).blur()
  hideTooltip()
  emit('click')
}
</script>

<template>
  <button
    type="button"
    class="icon-button"
    :class="{ active, 'with-label': showLabel }"
    :disabled="disabled"
    :aria-label="label"
    :aria-keyshortcuts="shortcut"
    :aria-pressed="active"
    @click="click"
    @mouseenter="show"
    @focus="show"
    @mouseleave="hideTooltip"
    @blur="hideTooltip"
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
