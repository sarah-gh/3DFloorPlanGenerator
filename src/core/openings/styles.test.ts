import { describe, expect, it } from 'vitest'
import { getOpeningStyle, sizeForStyle } from './styles'

const w = (id: string) => getOpeningStyle(id, 'window')

describe('switching opening styles', () => {
  it('drops the zero sill of a floor-to-ceiling window', () => {
    const full = { width: 200, height: 240, sillHeight: 0 }
    expect(sizeForStyle(w('window-transom'), full, Infinity, w('window-full'))).toEqual({
      width: 200,
      height: 160,
      sillHeight: 90,
    })
    expect(sizeForStyle(w('window-standard'), full, Infinity, w('window-full'))).toEqual({
      width: 200,
      height: 120,
      sillHeight: 90,
    })
  })

  it('keeps sizes the user chose when neither style sets them', () => {
    const own = { width: 180, height: 140, sillHeight: 70 }
    expect(sizeForStyle(w('window-grid'), own, Infinity, w('window-standard'))).toEqual(own)
  })

  it('takes the style’s own sizes', () => {
    const own = { width: 120, height: 120, sillHeight: 90 }
    expect(sizeForStyle(w('window-full'), own, Infinity, w('window-standard'))).toMatchObject({
      height: 240,
      sillHeight: 0,
    })
  })
})
