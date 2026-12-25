import { describe, expect, it } from 'vitest'
import { createProject } from '../model/factory'
import {
  backgroundBounds,
  calibrateBackground,
  removeBackground,
  setBackground,
  updateBackground,
} from './background'

const picture = { dataUrl: 'data:image/jpeg;base64,', width: 1000, height: 500 }

describe('background picture', () => {
  it('starts centered at one centimeter per pixel', () => {
    const project = createProject()
    setBackground(project, picture, { x: 0, y: 0 })
    expect(backgroundBounds(project.background!)).toEqual({
      x: -500,
      y: -250,
      width: 1000,
      height: 500,
    })
  })

  it('calibrates so the measured line gets the real length, keeping its first end fixed', () => {
    const project = createProject()
    setBackground(project, picture, { x: 500, y: 250 })
    // A line 200 px long on the picture is really 4 m.
    const a = { x: 100, y: 100 }
    const b = { x: 300, y: 100 }
    expect(calibrateBackground(project, a, b, 400)).toBe(true)
    const bg = project.background!
    expect(bg.scale).toBeCloseTo(2)
    // The picture pixel under `a` is still under `a`.
    const pixelAtA = { x: (a.x - 0) / 1, y: (a.y - 0) / 1 }
    expect(bg.position.x + pixelAtA.x * bg.scale).toBeCloseTo(a.x)
    expect(bg.position.y + pixelAtA.y * bg.scale).toBeCloseTo(a.y)
    // ...and the pixel that was under `b` is now 400 cm from `a`.
    expect(bg.position.x + 300 * bg.scale - a.x).toBeCloseTo(400)
  })

  it('refuses a zero-length line or a bad length', () => {
    const project = createProject()
    setBackground(project, picture, { x: 0, y: 0 })
    expect(calibrateBackground(project, { x: 1, y: 1 }, { x: 1, y: 1 }, 100)).toBe(false)
    expect(calibrateBackground(project, { x: 0, y: 0 }, { x: 10, y: 0 }, 0)).toBe(false)
    expect(project.background!.scale).toBe(1)
  })

  it('updates and removes', () => {
    const project = createProject()
    setBackground(project, picture, { x: 0, y: 0 })
    updateBackground(project, { opacity: 0.2 })
    expect(project.background!.opacity).toBe(0.2)
    removeBackground(project)
    expect(project.background).toBeNull()
  })
})
