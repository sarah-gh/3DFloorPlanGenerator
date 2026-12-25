import { reactive } from 'vue'

export interface Toast {
  id: number
  message: string
  kind: 'info' | 'error'
}

export const toasts = reactive<Toast[]>([])
let nextId = 1

/** Shows a short message at the bottom of the screen. */
export function showToast(message: string, kind: Toast['kind'] = 'info', ms = 3200) {
  const id = nextId++
  toasts.push({ id, message, kind })
  setTimeout(() => {
    const i = toasts.findIndex((t) => t.id === id)
    if (i >= 0) toasts.splice(i, 1)
  }, ms)
}
