<script setup lang="ts" generic="T extends string">
/** A row of mutually exclusive options. */
defineProps<{ value: T; options: { value: T; label: string }[] }>()
const emit = defineEmits<{ change: [value: T] }>()
</script>

<template>
  <span class="segmented" role="radiogroup">
    <button
      v-for="o in options"
      :key="o.value"
      type="button"
      role="radio"
      :aria-checked="o.value === value"
      :class="{ on: o.value === value }"
      @click="emit('change', o.value)"
    >
      {{ o.label }}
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
