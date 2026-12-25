import { reactive } from 'vue'
import type { Vec2 } from '@/core/model/types'

/** Pan and zoom of the 2D plan: screen = plan * scale + offset. */
export interface Viewport {
  /** Screen pixels per centimeter. */
  scale: number
  offsetX: number
  offsetY: number
  width: number
  height: number
}

export const MIN_SCALE = 0.05
export const MAX_SCALE = 8

export function createViewport() {
  const view = reactive<Viewport>({ scale: 0.6, offsetX: 80, offsetY: 80, width: 0, height: 0 })

  const toPlan = (screen: Vec2): Vec2 => ({
    x: (screen.x - view.offsetX) / view.scale,
    y: (screen.y - view.offsetY) / view.scale,
  })

  const toScreen = (p: Vec2): Vec2 => ({
    x: p.x * view.scale + view.offsetX,
    y: p.y * view.scale + view.offsetY,
  })

  /** Plan distance covering `px` screen pixels at the current zoom. */
  const px = (pixels: number) => pixels / view.scale

  function zoomAt(screen: Vec2, factor: number) {
    const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale * factor))
    const anchor = toPlan(screen)
    view.scale = next
    view.offsetX = screen.x - anchor.x * next
    view.offsetY = screen.y - anchor.y * next
  }

  function panBy(dx: number, dy: number) {
    view.offsetX += dx
    view.offsetY += dy
  }

  /** Fits the given plan points in view, with a margin in pixels. */
  function fit(points: Vec2[], margin = 80) {
    if (points.length === 0 || view.width === 0) return
    const xs = points.map((p) => p.x)
    const ys = points.map((p) => p.y)
    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    const minY = Math.min(...ys)
    const maxY = Math.max(...ys)
    const w = Math.max(maxX - minX, 100)
    const h = Math.max(maxY - minY, 100)
    const scale = Math.min((view.width - margin * 2) / w, (view.height - margin * 2) / h)
    view.scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))
    view.offsetX = view.width / 2 - ((minX + maxX) / 2) * view.scale
    view.offsetY = view.height / 2 - ((minY + maxY) / 2) * view.scale
  }

  return { view, toPlan, toScreen, px, zoomAt, panBy, fit }
}

export type ViewportApi = ReturnType<typeof createViewport>
