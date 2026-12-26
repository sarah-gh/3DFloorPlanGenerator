<script setup lang="ts">
/** A button that opens a short list of actions under it. */
import { onBeforeUnmount, ref } from 'vue'
import IconButton from './IconButton.vue'
import type { IconName } from './icons'

export interface MenuItem {
  label: string
  /** A second line explaining the item. */
  detail?: string
  shortcut?: string
  disabled?: boolean
  run: () => void
}

defineProps<{ icon: IconName; label: string; hint?: string; items: MenuItem[] }>()
const open = ref(false)
const root = ref<HTMLElement | null>(null)

function pick(item: MenuItem) {
  if (item.disabled) return
  open.value = false
  item.run()
}
function onPointer(e: PointerEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false
}
function onKey(e: KeyboardEvent) {
  if (open.value && e.key === 'Escape') {
    e.stopImmediatePropagation()
    open.value = false
  }
}
document.addEventListener('pointerdown', onPointer, true)
window.addEventListener('keydown', onKey, true)
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointer, true)
  window.removeEventListener('keydown', onKey, true)
})
</script>

<template>
  <div ref="root" class="menu-button">
    <IconButton
      :icon="icon"
      :label="label"
      :hint="hint"
      show-label
      :active="open"
      aria-haspopup="menu"
      :aria-expanded="open"
      @click="open = !open"
    />
    <div v-if="open" class="menu" role="menu" :aria-label="label">
      <button
        v-for="item in items"
        :key="item.label"
        type="button"
        role="menuitem"
        :disabled="item.disabled"
        @click="pick(item)"
      >
        <span class="line">
          <span>{{ item.label }}</span>
          <kbd v-if="item.shortcut">{{ item.shortcut }}</kbd>
        </span>
        <span v-if="item.detail" class="detail">{{ item.detail }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.menu-button {
  position: relative;
}
.menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  display: flex;
  flex-direction: column;
  min-width: 260px;
  max-width: calc(100vw - 16px);
  max-height: calc(100vh - 64px);
  overflow-y: auto;
  padding: 6px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow-lg);
  z-index: 40;
}
.menu button {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border: 0;
  border-radius: var(--radius);
  background: none;
  color: var(--text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.menu button:hover:not(:disabled) {
  background: var(--hover-soft);
}
.menu button:disabled {
  color: var(--text-faint);
  cursor: default;
}
.line {
  display: flex;
  justify-content: space-between;
  gap: 16px;
}
.detail {
  color: var(--text-muted);
  font-size: 12px;
}
kbd {
  color: var(--text-muted);
  font: inherit;
  font-size: 12px;
}
</style>
