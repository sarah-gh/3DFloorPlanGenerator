<script setup lang="ts">
/** Text field that commits on Enter or blur, and reverts on Escape. */
import { ref, watch } from 'vue'

const props = defineProps<{ value: string; placeholder?: string }>()
const emit = defineEmits<{ commit: [value: string] }>()

const draft = ref(props.value)
watch(
  () => props.value,
  (v) => (draft.value = v),
)

function commit() {
  if (draft.value !== props.value) emit('commit', draft.value)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
  if (e.key === 'Escape') {
    draft.value = props.value
    ;(e.target as HTMLInputElement).blur()
  }
}
</script>

<template>
  <input
    v-model="draft"
    class="text-input"
    type="text"
    :placeholder="placeholder"
    @blur="commit"
    @keydown="onKey"
  />
</template>

<style scoped>
.text-input {
  width: 100%;
  height: 30px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
}
.text-input:hover {
  border-color: #cfd4da;
}
.text-input:focus {
  border-color: var(--accent);
  outline: none;
}
</style>
