/**
 * Turns an SVG on the page into a picture. The plan's look comes from scoped CSS, which an
 * SVG loaded as an image does not see, so each element's computed style is copied onto it;
 * images (furniture plan pictures) are embedded, since an SVG image may not load others.
 */

const STYLE_PROPS = [
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
  'opacity',
  'visibility',
  'display',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'text-anchor',
  'dominant-baseline',
  'paint-order',
  'letter-spacing',
] as const

function inlineStyles(source: Element, target: Element) {
  const style = getComputedStyle(source)
  const declarations = STYLE_PROPS.map((p) => `${p}:${style.getPropertyValue(p)}`).join(';')
  target.setAttribute('style', declarations)
  for (let i = 0; i < source.children.length; i++) {
    inlineStyles(source.children[i]!, target.children[i]!)
  }
}

const dataUrls = new Map<string, Promise<string>>()
function toDataUrl(url: string): Promise<string> {
  if (url.startsWith('data:')) return Promise.resolve(url)
  let p = dataUrls.get(url)
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`${r.status} ${url}`))))
      .then(
        (blob) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result as string)
            reader.onerror = () => reject(reader.error)
            reader.readAsDataURL(blob)
          }),
      )
    dataUrls.set(url, p)
    p.catch(() => dataUrls.delete(url))
  }
  return p
}

/** A self-contained copy of the SVG as text. */
export async function standaloneSvg(svg: SVGSVGElement): Promise<string> {
  const copy = svg.cloneNode(true) as SVGSVGElement
  inlineStyles(svg, copy)
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  copy.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink')
  await Promise.all(
    [...copy.querySelectorAll('image')].map(async (img) => {
      const href = img.getAttribute('href') ?? img.getAttribute('xlink:href')
      if (!href) return
      try {
        img.setAttribute('href', await toDataUrl(new URL(href, location.href).href))
      } catch {
        img.remove()
      }
    }),
  )
  return new XMLSerializer().serializeToString(copy)
}

/** Draws the SVG onto a canvas `ratio` times its size, on a white background. */
export async function svgToCanvas(svg: SVGSVGElement, ratio = 1): Promise<HTMLCanvasElement> {
  const width = Number(svg.getAttribute('width'))
  const height = Number(svg.getAttribute('height'))
  const text = await standaloneSvg(svg)
  const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function canvasBlob(canvas: HTMLCanvasElement, type = 'image/png', quality = 0.92) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode'))), type, quality),
  )
}

/** Saves a file to the user's downloads. */
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** A file name from the project's name: "My house - Ground floor.png". */
export const fileName = (...parts: string[]) =>
  parts
    .map((p) => p.replace(/[^\w\- ]+/g, '').trim())
    .filter(Boolean)
    .join(' - ') || 'house'
