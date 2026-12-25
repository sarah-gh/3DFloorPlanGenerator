/**
 * A minimal PDF writer: one JPEG picture per page, centered and fitted inside the margins,
 * with an optional line of text under it. Enough for printing floor plans without a library.
 *
 * Sizes are in PDF points (1/72 inch). A4 landscape is 842 × 595.
 */

export interface PdfPage {
  /** JPEG file bytes. */
  jpeg: Uint8Array
  /** The picture's size in pixels. */
  width: number
  height: number
  /** A caption printed at the bottom of the page (Latin-1 characters only). */
  caption?: string
  /** This page's size, if not the document's. */
  size?: readonly [number, number]
}

export const PAGE_SIZES = {
  a4: [842, 595],
  a3: [1191, 842],
} as const

const MARGIN = 28
const CAPTION_SIZE = 10

/** Text for a PDF string: Latin-1, with ( ) \ escaped; other characters become "?". */
function pdfText(s: string): string {
  let out = ''
  for (const ch of s) {
    const code = ch.codePointAt(0)!
    const c = code < 32 || code > 255 ? '?' : ch
    out += c === '(' || c === ')' || c === '\\' ? `\\${c}` : c
  }
  return out
}

/** Latin-1 bytes of a string (every character is below 256 by then). */
function latin1(s: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i) & 0xff
  return bytes
}

/** Where the picture goes on the page: fitted inside the margins, above the caption. */
export function fitPicture(
  width: number,
  height: number,
  page: readonly [number, number],
  caption: boolean,
) {
  const [pw, ph] = page
  const bottom = MARGIN + (caption ? CAPTION_SIZE * 2 : 0)
  const boxW = pw - MARGIN * 2
  const boxH = ph - MARGIN - bottom
  const s = Math.min(boxW / width, boxH / height)
  const w = width * s
  const h = height * s
  return { x: (pw - w) / 2, y: bottom + (boxH - h) / 2, w, h }
}

export function buildPdf(
  pages: readonly PdfPage[],
  options: { title?: string; size?: readonly [number, number] } = {},
): Uint8Array<ArrayBuffer> {
  const size = options.size ?? PAGE_SIZES.a4
  const parts: Uint8Array[] = []
  const offsets: number[] = []
  let length = 0
  const push = (bytes: Uint8Array) => {
    parts.push(bytes)
    length += bytes.length
  }
  const text = (s: string) => push(latin1(s))
  /** Starts object `n` (objects are numbered from 1, in order). */
  const begin = (n: number) => {
    offsets[n] = length
    text(`${n} 0 obj\n`)
  }

  // Objects: 1 catalog, 2 pages, 3 font, 4 info, then per page: page, content, image.
  const pageObj = (i: number) => 5 + i * 3
  text('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')

  begin(1)
  text('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
  begin(2)
  const kids = pages.map((_, i) => `${pageObj(i)} 0 R`).join(' ')
  text(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>\nendobj\n`)
  begin(3)
  text(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
  )
  begin(4)
  text(
    `<< /Title (${pdfText(options.title ?? 'Floor plan')}) /Producer (House Designer) >>\nendobj\n`,
  )

  pages.forEach((page, i) => {
    const n = pageObj(i)
    const pageSize = page.size ?? size
    const box = fitPicture(page.width, page.height, pageSize, !!page.caption)
    let content = `q ${box.w.toFixed(2)} 0 0 ${box.h.toFixed(2)} ${box.x.toFixed(2)} ${box.y.toFixed(2)} cm /Im0 Do Q\n`
    if (page.caption) {
      content += `BT /F1 ${CAPTION_SIZE} Tf ${MARGIN} ${MARGIN} Td (${pdfText(page.caption)}) Tj ET\n`
    }
    begin(n)
    text(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageSize[0]} ${pageSize[1]}] ` +
        `/Resources << /Font << /F1 3 0 R >> /XObject << /Im0 ${n + 2} 0 R >> >> ` +
        `/Contents ${n + 1} 0 R >>\nendobj\n`,
    )
    begin(n + 1)
    text(`<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`)
    begin(n + 2)
    text(
      `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`,
    )
    push(page.jpeg)
    text('\nendstream\nendobj\n')
  })

  const count = pageObj(pages.length)
  const xref = length
  text(`xref\n0 ${count}\n0000000000 65535 f \n`)
  for (let n = 1; n < count; n++) text(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`)
  text(`trailer\n<< /Size ${count} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${xref}\n%%EOF\n`)

  const out = new Uint8Array(length)
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}
