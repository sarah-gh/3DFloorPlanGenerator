<script setup lang="ts">
/** Ready-made colors plus a custom color. For natural materials the colors are tints. */
import { PAINT_PALETTE } from '@/core/materials/palette'
import { NATURAL } from '@/core/materials/catalog'
import ColorInput from '@/ui/ColorInput.vue'

const props = defineProps<{ value: string; tint: boolean }>()
const emit = defineEmits<{ change: [color: string] }>()
const same = (c: string) => c.toLowerCase() === props.value.toLowerCase()
</script>

<template>
  <div class="palette">
    <div class="head">
      <span class="label">{{ tint ? 'Tint' : 'Color' }}</span>
      <button
        v-if="tint && !same(NATURAL)"
        type="button"
        class="link"
        @click="emit('change', NATURAL)"
      >
        Natural
      </button>
      <ColorInput
        :value="value"
        :label="tint ? 'Custom tint' : 'Custom color'"
        @commit="(c) => emit('change', c)"
      />
    </div>
    <div v-for="row in PAINT_PALETTE" :key="row.name" class="row" :aria-label="row.name">
      <button
        v-for="c in row.colors"
        :key="c"
        type="button"
        class="chip"
        :class="{ selected: same(c) }"
        :style="{ background: c }"
        :title="c"
        :aria-label="c"
        @click="emit('change', c)"
      />
    </div>
  </div>
</template>

<style scoped>
.palette {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 4px;
}
.label {
  color: var(--text-muted);
  font-size: 11px;
  margin-right: auto;
}
.link {
  border: 0;
  background: none;
  color: var(--accent);
  cursor: pointer;
  padding: 0;
}
.row {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 3px;
}
.chip {
  height: 22px;
  border: 0;
  border-radius: 4px;
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 12%);
  cursor: pointer;
}
.chip.selected {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
</style>
