import { describe, expect, it } from 'vitest'
import { buildPdf, fitPicture, PAGE_SIZES } from './pdf'

const decode = (b: Uint8Array) => Array.from(b, (c) => String.fromCharCode(c)).join('')
/** A stand-in for JPEG bytes (the writer copies them as they are). */
const fakeJpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9])

describe('pdf writer', () => {
  it('writes a valid cross-reference table', () => {
    const pdf = decode(
      buildPdf(
        [
          { jpeg: fakeJpeg, width: 400, height: 300, caption: 'Ground floor (1:100)' },
          { jpeg: fakeJpeg, width: 300, height: 400 },
        ],
        { title: 'Sample' },
      ),
    )
    expect(pdf.startsWith('%PDF-1.4')).toBe(true)
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true)
    expect(pdf).toContain('/Count 2')
    // Every xref entry points at the start of its object.
    const xrefAt = Number(pdf.match(/startxref\n(\d+)/)![1])
    expect(pdf.slice(xrefAt, xrefAt + 4)).toBe('xref')
    const entries = pdf.slice(xrefAt).split('\n').slice(3)
    for (let n = 1; n <= 10; n++) {
      const offset = Number(entries[n - 1]!.slice(0, 10))
      expect(pdf.slice(offset, offset + `${n} 0 obj`.length)).toBe(`${n} 0 obj`)
    }
    // Stream lengths match their contents.
    for (const m of pdf.matchAll(/\/Length (\d+) >>\nstream\n/g)) {
      const start = m.index! + m[0].length
      const end = pdf.indexOf('endstream', start)
      expect(end - start - Number(m[1])).toBeLessThanOrEqual(1)
    }
    expect(pdf).toContain('(Ground floor \\(1:100\\))')
  })

  it('fits a picture inside the margins, keeping its shape', () => {
    const box = fitPicture(2000, 1000, PAGE_SIZES.a4, false)
    expect(box.w / box.h).toBeCloseTo(2)
    expect(box.x).toBeGreaterThanOrEqual(28 - 1e-9)
    expect(box.x + box.w).toBeLessThanOrEqual(842 - 28 + 1e-9)
    expect(box.y + box.h).toBeLessThanOrEqual(595 - 28 + 1e-9)
  })
})
