<script setup lang="ts" generic="T extends string">
/** A drop-down list. */
defineProps<{ value: T; options: readonly { value: T; label: string }[]; label?: string }>()
defineEmits<{ change: [value: T] }>()
</script>

<template>
  <select
    class="select-input"
    :value="value"
    :aria-label="label"
    @change="$emit('change', ($event.target as HTMLSelectElement).value as T)"
  >
    <option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option>
  </select>
</template>

<style scoped>
.select-input {
  width: 100%;
  height: 30px;
  padding: 0 6px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
  font: inherit;
}
.select-input:hover {
  border-color: #cfd4da;
}
.select-input:focus {
  border-color: var(--accent);
  outline: none;
}
</style>
