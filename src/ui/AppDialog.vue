<script setup lang="ts">
/** A modal window with a title and a close button. Esc or a click outside closes it. */
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import IconButton from './IconButton.vue'

const props = withDefaults(defineProps<{ title: string; width?: number }>(), { width: 560 })
const emit = defineEmits<{ close: [] }>()
const box = ref<HTMLElement | null>(null)

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    // The dialog takes Esc before the editor's own shortcuts.
    e.stopImmediatePropagation()
    e.preventDefault()
    emit('close')
  }
}
onMounted(async () => {
  window.addEventListener('keydown', onKey, true)
  await nextTick()
  box.value?.focus()
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <div class="backdrop" @click.self="emit('close')">
    <section
      ref="box"
      class="dialog"
      role="dialog"
      aria-modal="true"
      :aria-label="props.title"
      tabindex="-1"
      :style="{ width: `min(${props.width}px, calc(100vw - 32px))` }"
    >
      <header>
        <h2>{{ props.title }}</h2>
        <IconButton icon="close" label="Close" shortcut="Esc" @click="emit('close')" />
      </header>
      <div class="body"><slot /></div>
      <footer v-if="$slots.footer"><slot name="footer" /></footer>
    </section>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgb(20 24 30 / 35%);
  z-index: 55;
}
.dialog {
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - 48px);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow-lg);
  outline: none;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 14px 6px 20px;
}
h2 {
  margin: 0;
  font-size: 16px;
}
.body {
  padding: 4px 20px 16px;
  overflow-y: auto;
}
footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 20px 16px;
  border-top: 1px solid var(--border);
}
</style>
