/**
 * Draws rugs on a canvas: the same picture is the 3D rug's texture, its top view on the plan
 * and its catalog thumbnail. The canvas covers the rug's footprint (width across, depth
 * down, the back at the top); round rugs are the ellipse inside it.
 */
import { getRugPreset, rugKey, type RugStyle } from '@/core/furniture/rugs'

/** A small, fixed random sequence, so a rug's weave looks the same every time it is drawn. */
function random(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16)
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + amount * 255)))
  const r = f((n >> 16) & 255)
  const g = f((n >> 8) & 255)
  const b = f(n & 255)
  return `rgb(${r}, ${g}, ${b})`
}

/** A diamond centered at (x, y), `w` wide and `h` tall. */
function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.beginPath()
  ctx.moveTo(x, y - h / 2)
  ctx.lineTo(x + w / 2, y)
  ctx.lineTo(x, y + h / 2)
  ctx.lineTo(x - w / 2, y)
  ctx.closePath()
}

/** A frame `inset` from the edge, `band` thick, following the rug's shape. */
function frame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  round: boolean,
  inset: number,
  band: number,
  color: string,
) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = band
  const i = inset + band / 2
  ctx.beginPath()
  if (round) ctx.ellipse(w / 2, h / 2, w / 2 - i, h / 2 - i, 0, 0, Math.PI * 2)
  else ctx.rect(i, i, w - 2 * i, h - 2 * i)
  ctx.stroke()
  ctx.restore()
}

function drawPattern(ctx: CanvasRenderingContext2D, w: number, h: number, style: RugStyle) {
  const { color, accent, round } = style
  const unit = Math.min(w, h)
  switch (style.pattern) {
    case 'plain':
      frame(ctx, w, h, round, unit * 0.03, unit * 0.012, shade(color, -0.08))
      break
    case 'border':
      frame(ctx, w, h, round, unit * 0.05, unit * 0.06, accent)
      frame(ctx, w, h, round, unit * 0.14, unit * 0.012, accent)
      break
    case 'stripes': {
      // Bands across the rug, of two widths, in the accent and a lighter accent.
      const rows = Math.max(5, Math.round(h / (unit * 0.16)))
      const step = h / rows
      ctx.save()
      for (let i = 0; i < rows; i++) {
        if (i % 2 === 0) continue
        ctx.fillStyle = i % 4 === 1 ? accent : shade(accent, 0.25)
        ctx.fillRect(0, i * step + step * 0.15, w, step * 0.7)
      }
      ctx.restore()
      break
    }
    case 'checks': {
      const n = Math.max(3, Math.round(unit / (unit * 0.18)))
      const size = unit / n
      ctx.save()
      ctx.fillStyle = accent
      for (let y = 0, row = 0; y < h; y += size, row++) {
        for (let x = 0, col = 0; x < w; x += size, col++) {
          if ((row + col) % 2 === 0) ctx.fillRect(x, y, size, size)
        }
      }
      ctx.restore()
      break
    }
    case 'kilim': {
      frame(ctx, w, h, round, unit * 0.04, unit * 0.05, accent)
      // Rows of diamonds between thin bands.
      const inner = unit * 0.14
      const rows = Math.max(3, Math.round((h - 2 * inner) / (unit * 0.22)))
      const rowH = (h - 2 * inner) / rows
      const cols = Math.max(2, Math.round((w - 2 * inner) / rowH))
      const colW = (w - 2 * inner) / cols
      ctx.save()
      for (let r = 0; r < rows; r++) {
        const cy = inner + rowH * (r + 0.5)
        ctx.fillStyle = r % 2 ? accent : shade(accent, 0.3)
        for (let c = 0; c < cols; c++) {
          diamond(ctx, inner + colW * (c + 0.5), cy, colW * 0.8, rowH * 0.8)
          ctx.fill()
        }
        ctx.fillStyle = shade(color, -0.15)
        ctx.fillRect(inner, inner + rowH * r - unit * 0.004, w - 2 * inner, unit * 0.008)
      }
      ctx.restore()
      break
    }
    case 'medallion': {
      // A wide border with a running pattern, corner pieces and a medallion in the middle.
      const b = unit * 0.13
      frame(ctx, w, h, round, unit * 0.03, b, accent)
      frame(ctx, w, h, round, unit * 0.03 + b * 0.35, b * 0.12, color)
      frame(ctx, w, h, round, unit * 0.03 + b + unit * 0.012, unit * 0.01, accent)
      ctx.save()
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.ellipse(w / 2, h / 2, unit * 0.2, Math.min(h * 0.24, unit * 0.32), 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.ellipse(w / 2, h / 2, unit * 0.13, Math.min(h * 0.17, unit * 0.23), 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = accent
      diamond(ctx, w / 2, h / 2, unit * 0.12, unit * 0.2)
      ctx.fill()
      // Points above and below the medallion.
      diamond(ctx, w / 2, h / 2 - Math.min(h * 0.3, unit * 0.4), unit * 0.07, unit * 0.12)
      ctx.fill()
      diamond(ctx, w / 2, h / 2 + Math.min(h * 0.3, unit * 0.4), unit * 0.07, unit * 0.12)
      ctx.fill()
      if (!round) {
        const c = unit * 0.03 + b + unit * 0.03
        const r = unit * 0.14
        for (const [x, y, a] of [
          [c, c, 0],
          [w - c, c, Math.PI / 2],
          [w - c, h - c, Math.PI],
          [c, h - c, -Math.PI / 2],
        ] as const) {
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.arc(x, y, r, a, a + Math.PI / 2)
          ctx.closePath()
          ctx.fill()
        }
      }
      ctx.restore()
      break
    }
  }
}

/** Paints a rug filling a `w` × `h` canvas (pixels). */
export function drawRug(ctx: CanvasRenderingContext2D, w: number, h: number, style: RugStyle) {
  ctx.save()
  ctx.beginPath()
  if (style.round) ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
  else ctx.rect(0, 0, w, h)
  ctx.clip()
  ctx.fillStyle = style.color
  ctx.fillRect(0, 0, w, h)
  drawPattern(ctx, w, h, style)
  // The weave: fine speckles, lighter and darker, so the rug does not look painted.
  const next = random(w * 31 + h)
  const dots = Math.round((w * h) / 18)
  for (let i = 0; i < dots; i++) {
    ctx.fillStyle = next() < 0.5 ? 'rgba(0, 0, 0, 0.06)' : 'rgba(255, 255, 255, 0.05)'
    ctx.fillRect(next() * w, next() * h, 1.4, 1.4)
  }
  ctx.restore()
}

/** A canvas with the rug drawn on it, at `perCm` pixels per cm (at most `maxSide` px). */
export function rugCanvas(
  style: RugStyle,
  width: number,
  depth: number,
  perCm = 2,
  maxSide = 1024,
): HTMLCanvasElement {
  const scale = Math.min(perCm, maxSide / Math.max(width, depth))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(8, Math.round(width * scale))
  canvas.height = Math.max(8, Math.round(depth * scale))
  drawRug(canvas.getContext('2d')!, canvas.width, canvas.height, style)
  return canvas
}

const urls = new Map<string, string>()
function cached(key: string, make: () => string): string {
  let url = urls.get(key)
  if (!url) {
    // Rugs being resized make many sizes: keep only the recent ones.
    if (urls.size > 200) urls.delete(urls.keys().next().value!)
    url = make()
    urls.set(key, url)
  }
  return url
}

/** The rug's top view for the plan, as an image URL. */
export function rugPlanUrl(style: RugStyle, width: number, depth: number): string {
  return cached(`plan|${rugKey(style, width, depth)}`, () =>
    rugCanvas(style, width, depth, 1, 512).toDataURL('image/png'),
  )
}

/** A catalog thumbnail of a rug preset: the rug seen from above, on a light background. */
export function rugThumbUrl(catalogId: string): string {
  const preset = getRugPreset(catalogId)
  if (!preset) return ''
  return cached(`thumb|${catalogId}`, () => {
    const size = 256
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')!
    const [w, d] = preset.size
    const fit = (size * 0.84) / Math.max(w, d)
    const rw = w * fit
    const rh = d * fit
    ctx.translate((size - rw) / 2, (size - rh) / 2)
    ctx.shadowColor = 'rgba(0, 0, 0, 0.18)'
    ctx.shadowBlur = 8
    ctx.shadowOffsetY = 3
    ctx.fillStyle = preset.color
    ctx.beginPath()
    if (preset.round) ctx.ellipse(rw / 2, rh / 2, rw / 2, rh / 2, 0, 0, Math.PI * 2)
    else ctx.rect(0, 0, rw, rh)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    drawRug(ctx, rw, rh, preset)
    return canvas.toDataURL('image/png')
  })
}
