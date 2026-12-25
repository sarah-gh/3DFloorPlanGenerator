import { footprintSize } from '@/core/furniture/catalog'
import type { Level } from '@/core/model/types'

/** The box around everything drawn on a level (walls, outdoor areas, furniture), in cm. */
export function levelBounds(level: Level, margin = 80) {
  const xs: number[] = []
  const ys: number[] = []
  for (const n of Object.values(level.nodes)) {
    xs.push(n.position.x)
    ys.push(n.position.y)
  }
  for (const a of Object.values(level.areas))
    for (const p of a.points) {
      xs.push(p.x)
      ys.push(p.y)
    }
  for (const f of Object.values(level.furniture)) {
    const { width, depth } = footprintSize(f.catalogId, f.size)
    const r = Math.hypot(width, depth) / 2
    xs.push(f.position.x - r, f.position.x + r)
    ys.push(f.position.y - r, f.position.y + r)
  }
  if (xs.length === 0) return null
  return {
    x: Math.min(...xs) - margin,
    y: Math.min(...ys) - margin,
    width: Math.max(...xs) - Math.min(...xs) + margin * 2,
    height: Math.max(...ys) - Math.min(...ys) + margin * 2,
  }
}

/** A round length for a scale bar about a fifth of `span` cm long. */
export function scaleBarLength(span: number): number {
  const target = span / 5
  for (const step of [50, 100, 200, 500, 1000, 2000, 5000]) if (step >= target) return step
  return 10000
}
