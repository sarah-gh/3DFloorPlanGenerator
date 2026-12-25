<script setup lang="ts">
/**
 * Length field: shows a length in the project's units and accepts typed lengths in any unit
 * ("3.2m", "320", `10' 6"`). Commits on Enter or blur; invalid text reverts.
 */
import { computed } from 'vue'
import { formatLength, parseLength } from '@/core/units/length'
import type { UnitSystem } from '@/core/model/types'
import TextInput from './TextInput.vue'

const props = withDefaults(
  defineProps<{ value: number; units: UnitSystem; min?: number; max?: number }>(),
  { min: 0, max: 100000 },
)
const emit = defineEmits<{ commit: [cm: number] }>()

const text = computed(() => formatLength(props.value, props.units))

function onCommit(raw: string) {
  const cm = parseLength(raw, props.units)
  if (cm === null) return
  const clamped = Math.min(props.max, Math.max(props.min, cm))
  if (Math.abs(clamped - props.value) > 1e-6) emit('commit', clamped)
}
</script>

<template>
  <TextInput :key="text" :value="text" @commit="onCommit" />
</template>
