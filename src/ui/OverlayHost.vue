<script setup lang="ts">
/** Renders toasts and the confirm dialog. Mount once, at the app root. */
import { nextTick, ref, watch } from 'vue'
import { pendingConfirm } from './dialog'
import { toasts } from './toast'

const confirmButton = ref<HTMLButtonElement | null>(null)
watch(pendingConfirm, async (req) => {
  if (req) {
    await nextTick()
    confirmButton.value?.focus()
  }
})
</script>

<template>
  <div class="toasts" aria-live="polite">
    <div v-for="t in toasts" :key="t.id" class="toast" :class="t.kind">{{ t.message }}</div>
  </div>
  <div
    v-if="pendingConfirm"
    class="backdrop"
    @click.self="pendingConfirm.resolve(false)"
    @keydown.esc="pendingConfirm.resolve(false)"
  >
    <div class="dialog" role="dialog" aria-modal="true" :aria-label="pendingConfirm.title">
      <h2>{{ pendingConfirm.title }}</h2>
      <p>{{ pendingConfirm.message }}</p>
      <div class="actions">
        <button type="button" class="secondary" @click="pendingConfirm.resolve(false)">
          Cancel
        </button>
        <button
          ref="confirmButton"
          type="button"
          class="primary"
          :class="{ danger: pendingConfirm.danger }"
          @click="pendingConfirm.resolve(true)"
        >
          {{ pendingConfirm.confirmLabel }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.toasts {
  position: fixed;
  left: 50%;
  bottom: 48px;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
  z-index: 50;
  pointer-events: none;
}
.toast {
  padding: 9px 14px;
  border-radius: var(--radius);
  background: var(--text);
  color: var(--surface);
  box-shadow: var(--shadow-lg);
}
.toast.error {
  background: var(--danger);
}
.backdrop {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgb(20 24 30 / 35%);
  z-index: 60;
}
.dialog {
  width: min(420px, calc(100vw - 32px));
  padding: 20px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow-lg);
}
h2 {
  margin: 0 0 8px;
  font-size: 15px;
}
p {
  margin: 0 0 20px;
  color: var(--text-muted);
  line-height: 1.5;
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
button {
  height: 32px;
  padding: 0 14px;
  border-radius: var(--radius);
  border: 1px solid var(--border);
  background: var(--surface);
  cursor: pointer;
}
.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-text);
}
.primary.danger {
  border-color: var(--danger);
  background: var(--danger);
}
</style>
