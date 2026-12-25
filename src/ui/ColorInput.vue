<script setup lang="ts">
/** Color swatch that opens the system color picker; commits when the picker closes. */
defineProps<{ value: string; label?: string }>()
const emit = defineEmits<{ commit: [color: string] }>()
</script>

<template>
  <span class="color-input">
    <input
      type="color"
      :value="value"
      :aria-label="label ?? 'Color'"
      @change="emit('commit', ($event.target as HTMLInputElement).value)"
    />
    <span class="hex">{{ value }}</span>
  </span>
</template>

<style scoped>
.color-input {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
input {
  width: 30px;
  height: 26px;
  padding: 2px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  cursor: pointer;
}
.hex {
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
</style>
