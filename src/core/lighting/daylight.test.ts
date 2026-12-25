import { describe, expect, it } from 'vitest'
import { daylight, formatHour, wrapHour } from './daylight'

describe('daylight', () => {
  it('puts the sun high at noon and lights strongly', () => {
    const noon = daylight(12)
    expect(noon.direction.y).toBeGreaterThan(0.8)
    expect(noon.sunIntensity).toBeCloseTo(2.2)
    expect(noon.night).toBe(0)
  })

  it('rises in the east and sets in the west', () => {
    expect(daylight(7).direction.x).toBeGreaterThan(0.5)
    expect(daylight(17).direction.x).toBeLessThan(-0.5)
  })

  it('is dark at night, with a dim moon above the horizon', () => {
    const night = daylight(23)
    expect(night.night).toBe(1)
    expect(night.sunIntensity).toBeLessThan(0.5)
    expect(night.direction.y).toBeGreaterThan(0.5)
    expect(night.environment).toBeLessThan(0.1)
  })

  it('blends smoothly and wraps around midnight', () => {
    expect(daylight(24).skyColor).toBe(daylight(0).skyColor)
    const a = daylight(17.9).night
    const b = daylight(18.1).night
    expect(Math.abs(a - b)).toBeLessThan(0.2)
    expect(wrapHour(-1)).toBe(23)
  })

  it('formats times', () => {
    expect(formatHour(13.5)).toBe('13:30')
    expect(formatHour(0)).toBe('00:00')
    expect(formatHour(23.99)).toBe('23:59')
  })
})
