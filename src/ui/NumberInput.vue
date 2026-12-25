<script setup lang="ts">
/** Plain number field with a unit suffix, committing on Enter or blur. */
import TextInput from './TextInput.vue'

const props = withDefaults(
  defineProps<{ value: number; suffix?: string; min?: number; max?: number; digits?: number }>(),
  { suffix: '', min: -Infinity, max: Infinity, digits: 0 },
)
const emit = defineEmits<{ commit: [value: number] }>()

function onCommit(raw: string) {
  const v = Number(raw.replace(props.suffix, '').replace(',', '.').trim())
  if (!Number.isFinite(v)) return
  emit('commit', Math.min(props.max, Math.max(props.min, v)))
}
</script>

<template>
  <TextInput :key="value" :value="`${value.toFixed(digits)}${suffix}`" @commit="onCommit" />
</template>
