import { describe, expect, it } from 'vitest'
import { formatArea, formatLength, parseLength } from './length'

describe('formatLength', () => {
  it('formats metric lengths', () => {
    expect(formatLength(45, 'metric')).toBe('45 cm')
    expect(formatLength(325, 'metric')).toBe('3.25 m')
  })
  it('formats imperial lengths', () => {
    expect(formatLength(325.12, 'imperial')).toBe(`10' 8"`)
    expect(formatLength(15.24, 'imperial')).toBe('6"')
  })
})

describe('formatArea', () => {
  it('formats square meters and feet', () => {
    expect(formatArea(120000, 'metric')).toBe('12.0 m²')
    expect(formatArea(92903, 'imperial')).toBe('100 sq ft')
  })
})

describe('parseLength', () => {
  it.each([
    ['320', 320],
    ['3.2m', 320],
    ['3,2 m', 320],
    ['320 cm', 320],
    ['2500mm', 250],
  ])('parses metric %s', (text, cm) => {
    expect(parseLength(text, 'metric')).toBeCloseTo(cm)
  })

  it.each([
    [`10'`, 304.8],
    [`10' 6"`, 320.04],
    [`10'6`, 320.04],
    [`126"`, 320.04],
    ['12', 30.48],
  ])('parses imperial %s', (text, cm) => {
    expect(parseLength(text, 'imperial')).toBeCloseTo(cm)
  })

  it('rejects text that is not a length', () => {
    expect(parseLength('', 'metric')).toBeNull()
    expect(parseLength('abc', 'metric')).toBeNull()
    expect(parseLength('3 km', 'metric')).toBeNull()
  })
})
