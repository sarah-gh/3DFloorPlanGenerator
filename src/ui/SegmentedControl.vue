<script setup lang="ts" generic="T extends string">
/**
 * A row of mutually exclusive options. Options may have an icon; a parent can hide the
 * labels (`.segmented .label`) to save room, and the tooltip then names the option.
 */
import AppIcon from './AppIcon.vue'
import type { IconName } from './icons'
import { hideTooltip, showTooltip } from './tooltip'

export interface SegmentedOption<V extends string> {
  value: V
  label: string
  icon?: IconName
  /** One line on what the option does, shown in the tooltip. */
  hint?: string
}

defineProps<{ value: T; options: SegmentedOption<T>[] }>()
const emit = defineEmits<{ change: [value: T] }>()

function show(e: Event, o: SegmentedOption<T>) {
  const el = e.currentTarget as HTMLElement
  const label = el.querySelector<HTMLElement>('.label')
  const labelHidden = !label || label.offsetParent === null
  if (!o.hint && !labelHidden) return
  showTooltip(el, { label: o.label, detail: o.hint })
}

function pick(e: MouseEvent, value: T) {
  if (e.detail > 0) (e.currentTarget as HTMLElement).blur()
  hideTooltip()
  emit('change', value)
}
</script>

<template>
  <span class="segmented" role="radiogroup">
    <button
      v-for="o in options"
      :key="o.value"
      type="button"
      role="radio"
      :aria-checked="o.value === value"
      :aria-label="o.label"
      :class="{ on: o.value === value }"
      @click="pick($event, o.value)"
      @mouseenter="show($event, o)"
      @focus="show($event, o)"
      @mouseleave="hideTooltip"
      @blur="hideTooltip"
    >
      <AppIcon v-if="o.icon" :name="o.icon" :size="16" />
      <span class="label">{{ o.label }}</span>
    </button>
  </span>
</template>

<style scoped>
.segmented {
  display: inline-flex;
  padding: 2px;
  border-radius: var(--radius);
  background: var(--surface-3);
}
button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 10px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  white-space: nowrap;
}
button.on {
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 1px 2px rgb(0 0 0 / 10%);
}
</style>
