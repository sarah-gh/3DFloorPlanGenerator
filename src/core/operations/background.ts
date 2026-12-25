import { distance } from '../geometry/vec2'
import type { BackgroundImage, Project, Vec2 } from '../model/types'

/** Opacity a new background picture starts with. */
export const DEFAULT_BACKGROUND_OPACITY = 0.5
/** Scale a new picture starts with before calibration: one pixel is one centimeter. */
export const DEFAULT_BACKGROUND_SCALE = 1

/** Places a new picture centered on `center`. Replaces any previous one. */
export function setBackground(
  project: Project,
  picture: { dataUrl: string; width: number; height: number },
  center: Vec2,
) {
  const scale = DEFAULT_BACKGROUND_SCALE
  project.background = {
    ...picture,
    scale,
    opacity: DEFAULT_BACKGROUND_OPACITY,
    position: {
      x: center.x - (picture.width * scale) / 2,
      y: center.y - (picture.height * scale) / 2,
    },
  }
}

export function removeBackground(project: Project) {
  project.background = null
}

export function updateBackground(
  project: Project,
  patch: Partial<Pick<BackgroundImage, 'opacity' | 'position' | 'scale'>>,
) {
  if (!project.background) return
  Object.assign(project.background, patch)
}

/**
 * Rescales the picture so the line from `a` to `b` (as it lies on the picture now) becomes
 * `realLength` long. `a` stays where it is, so the user's first click is the fixed point.
 * Returns false when the line is too short to calibrate against.
 */
export function calibrateBackground(project: Project, a: Vec2, b: Vec2, realLength: number) {
  const bg = project.background
  const current = distance(a, b)
  if (!bg || current < 1e-6 || !(realLength > 0)) return false
  const factor = realLength / current
  bg.scale *= factor
  bg.position = {
    x: a.x + (bg.position.x - a.x) * factor,
    y: a.y + (bg.position.y - a.y) * factor,
  }
  return true
}

/** Plan rectangle the picture covers. */
export const backgroundBounds = (bg: BackgroundImage) => ({
  x: bg.position.x,
  y: bg.position.y,
  width: bg.width * bg.scale,
  height: bg.height * bg.scale,
})
