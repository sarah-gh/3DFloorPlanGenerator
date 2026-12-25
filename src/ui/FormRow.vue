<script setup lang="ts">
import { useId } from 'vue'

defineProps<{ label: string; hint?: string }>()
const labelId = useId()
</script>

<template>
  <div class="form-row" role="group" :aria-labelledby="labelId">
    <span :id="labelId" class="label" :title="hint">{{ label }}</span>
    <span class="control"><slot /></span>
  </div>
</template>

<style scoped>
.form-row {
  display: grid;
  grid-template-columns: 92px 1fr;
  align-items: center;
  gap: 8px;
  min-height: 32px;
}
.label {
  color: var(--text-muted);
}
.control {
  display: flex;
  gap: 6px;
  align-items: center;
  min-width: 0;
}
</style>
