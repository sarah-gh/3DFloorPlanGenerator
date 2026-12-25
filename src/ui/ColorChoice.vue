<script setup lang="ts">
/**
 * A color: quick picks, the system picker for any other, and optionally "Original" to go
 * back to no color of its own (`null`).
 */
import ColorInput from './ColorInput.vue'

const props = defineProps<{
  /** The chosen color, or null for the item's own. */
  value: string | null
  presets: readonly { name: string; color: string }[]
  label: string
  /** What the picker shows when there is no color of its own. */
  fallback?: string
  /** Offer "Original" (back to null). */
  resettable?: boolean
}>()
const emit = defineEmits<{ commit: [color: string | null] }>()
const same = (a: string | null, b: string) => !!a && a.toLowerCase() === b.toLowerCase()
</script>

<template>
  <div class="color-choice">
    <div class="presets">
      <button
        v-if="props.resettable"
        type="button"
        class="original"
        :class="{ on: value === null }"
        :aria-label="`Original ${label.toLowerCase()}`"
        title="Original"
        @click="emit('commit', null)"
      >
        <span />
      </button>
      <button
        v-for="p in presets"
        :key="p.color"
        type="button"
        class="swatch"
        :class="{ on: same(value, p.color) }"
        :style="{ background: p.color }"
        :aria-label="`${p.name} ${label.toLowerCase()}`"
        :title="p.name"
        @click="emit('commit', p.color)"
      />
    </div>
    <ColorInput
      :label="label"
      :value="value ?? fallback ?? '#ffffff'"
      @commit="(c) => emit('commit', c)"
    />
  </div>
</template>

<style scoped>
.color-choice {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.presets {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.swatch,
.original {
  width: 19px;
  height: 19px;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 50%;
  cursor: pointer;
}
.original {
  position: relative;
  overflow: hidden;
  background: var(--surface);
}
/* A struck-through circle: no color of its own. */
.original span {
  position: absolute;
  top: 50%;
  left: -2px;
  width: 24px;
  height: 1.5px;
  background: #c4473b;
  transform: rotate(-45deg);
}
.swatch.on,
.original.on {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
</style>
