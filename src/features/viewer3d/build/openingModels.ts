/**
 * Procedural door and window models, one per style in core/openings/styles.ts. They are
 * built in the opening's local frame: x along the wall, y up, z across the wall (+z toward
 * the wall's right face). Sizes follow the opening, so a style fits any width and height.
 */
import * as THREE from 'three'
import type { Opening } from '@/core/model/types'
import { getOpeningStyle } from '@/core/openings/styles'
import type { MaterialLibrary } from './materials'

/** Width of door and window frames, in cm. */
const FRAME = 6
/** Width of a door leaf's stiles and rails. */
const STILE = 12
const SASH = 4
const MUNTIN = 1.6
const LEAF_DEPTH = 4
const BOX = new THREE.BoxGeometry(1, 1, 1)

type Size = [number, number, number]

function box(material: THREE.Material, size: Size, position: Size): THREE.Mesh {
  const mesh = new THREE.Mesh(BOX, material)
  mesh.scale.set(...size)
  mesh.position.set(...position)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function pane(
  g: THREE.Group,
  m: MaterialLibrary,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
) {
  const glass = box(m.glass, [w, h, 0.8], [x, y, z])
  glass.castShadow = false
  g.add(glass)
}

/** A rectangle of four bars (a frame or a sash) in the x/y plane. */
function rectFrame(
  g: THREE.Group,
  material: THREE.Material,
  w: number,
  h: number,
  bar: number,
  depth: number,
  center: Size,
) {
  const [x, y, z] = center
  g.add(box(material, [bar, h, depth], [x - w / 2 + bar / 2, y, z]))
  g.add(box(material, [bar, h, depth], [x + w / 2 - bar / 2, y, z]))
  g.add(box(material, [w - bar * 2, bar, depth], [x, y - h / 2 + bar / 2, z]))
  g.add(box(material, [w - bar * 2, bar, depth], [x, y + h / 2 - bar / 2, z]))
}

/** Lever handles on both faces of a leaf, at `x`. */
function handles(g: THREE.Group, m: MaterialLibrary, x: number, z: number, pointing: number) {
  for (const side of [-1, 1]) {
    const zz = z + side * (LEAF_DEPTH / 2 + 2)
    g.add(box(m.metal, [3.5, 3.5, 3], [x, 100, z + side * (LEAF_DEPTH / 2 + 0.8)]))
    g.add(box(m.metal, [12, 2, 2], [x + pointing * 5, 100, zz]))
  }
}

/** Raised panels on both faces of a leaf, so it reads as a panel door. */
function panels(g: THREE.Group, m: MaterialLibrary, w: number, h: number, x: number, z: number) {
  const inner = w - STILE * 2
  const lowerH = h * 0.36
  const upperH = h - lowerH - STILE * 3.2
  const cols = inner > 70 ? 2 : 1
  const gap = cols === 2 ? STILE * 0.8 : 0
  const pw = (inner - gap) / cols
  for (let c = 0; c < cols; c++) {
    const px = x - inner / 2 + pw / 2 + c * (pw + gap)
    for (const side of [-1, 1]) {
      const pz = z + side * (LEAF_DEPTH / 2 + 0.3)
      g.add(box(m.doorLeaf, [pw, lowerH, 0.8], [px, STILE * 1.2 + lowerH / 2, pz]))
      g.add(box(m.doorLeaf, [pw, upperH, 0.8], [px, h - STILE - upperH / 2, pz]))
    }
  }
}

/** A glazed leaf: solid below, glass above, with a wooden frame around the glass. */
function glazedLeaf(
  g: THREE.Group,
  m: MaterialLibrary,
  w: number,
  h: number,
  x: number,
  z: number,
  bars: boolean,
) {
  const lowerTop = Math.min(95, h * 0.45)
  g.add(box(m.doorLeaf, [w, lowerTop, LEAF_DEPTH], [x, lowerTop / 2, z]))
  g.add(
    box(
      m.doorLeaf,
      [STILE, h - lowerTop, LEAF_DEPTH],
      [x - w / 2 + STILE / 2, (h + lowerTop) / 2, z],
    ),
  )
  g.add(
    box(
      m.doorLeaf,
      [STILE, h - lowerTop, LEAF_DEPTH],
      [x + w / 2 - STILE / 2, (h + lowerTop) / 2, z],
    ),
  )
  g.add(box(m.doorLeaf, [w - STILE * 2, STILE, LEAF_DEPTH], [x, h - STILE / 2, z]))
  const gw = w - STILE * 2
  const gh = h - lowerTop - STILE
  pane(g, m, gw, gh, x, lowerTop + gh / 2, z)
  if (bars) {
    const rows = Math.max(2, Math.round(gh / 35))
    for (let r = 1; r < rows; r++)
      g.add(
        box(m.doorLeaf, [gw, MUNTIN * 1.5, LEAF_DEPTH * 0.6], [x, lowerTop + (gh / rows) * r, z]),
      )
    if (gw > 45)
      g.add(box(m.doorLeaf, [MUNTIN * 1.5, gh, LEAF_DEPTH * 0.6], [x, lowerTop + gh / 2, z]))
  }
}

function door(o: Opening, depth: number, m: MaterialLibrary): THREE.Group {
  const g = new THREE.Group()
  const style = getOpeningStyle(o.catalogId, 'door').id
  const w = o.width
  const h = o.height
  // The frame (jambs and head) wraps the wall's thickness.
  const frameDepth = depth + 2
  g.add(box(m.frame, [FRAME, h, frameDepth], [-w / 2 + FRAME / 2, h / 2, 0]))
  g.add(box(m.frame, [FRAME, h, frameDepth], [w / 2 - FRAME / 2, h / 2, 0]))
  g.add(box(m.frame, [w, FRAME, frameDepth], [0, h - FRAME / 2, 0]))

  const lw = w - FRAME * 2
  const lh = h - FRAME
  // A swinging leaf sits flush with the face it opens toward.
  const z = (o.flipped ? 1 : -1) * (depth / 2 - LEAF_DEPTH / 2 - 1)
  const hingeSign = o.hingeSide === 'start' ? -1 : 1

  if (style === 'door-sliding') {
    // Two glass panels in a light frame, one behind the other.
    const pw = lw * 0.52
    for (const [x, zz] of [
      [-lw / 2 + pw / 2, -depth / 6],
      [lw / 2 - pw / 2, depth / 6],
    ] as const) {
      rectFrame(g, m.frame, pw, lh, 5, 3.5, [x, lh / 2, zz])
      pane(g, m, pw - 10, lh - 10, x, lh / 2, zz)
    }
    g.add(box(m.metal, [2, 30, 2], [-lw / 2 + pw - 8, 100, -depth / 6 - 3]))
    g.add(box(m.metal, [2, 30, 2], [lw / 2 - pw + 8, 100, depth / 6 + 3]))
    return g
  }

  if (style === 'door-double') {
    const half = lw / 2
    for (const side of [-1, 1]) {
      const x = side * (half / 2)
      glazedLeaf(g, m, half - 0.5, lh, x, z, true)
      handles(g, m, side * 7, z, side)
    }
    return g
  }

  if (style === 'door-glazed') {
    glazedLeaf(g, m, lw, lh, 0, z, false)
  } else {
    g.add(box(m.doorLeaf, [lw, lh, LEAF_DEPTH], [0, lh / 2, z]))
    if (style === 'door-single') panels(g, m, lw, lh, 0, z)
  }
  const handleX = -hingeSign * (lw / 2 - 8)
  handles(g, m, handleX, z, hingeSign)
  return g
}

function windowModel(o: Opening, depth: number, m: MaterialLibrary): THREE.Group {
  const g = new THREE.Group()
  const style = getOpeningStyle(o.catalogId, 'window').id
  const w = o.width
  const h = o.height
  const y0 = o.sillHeight
  const cy = y0 + h / 2
  const frameDepth = Math.min(depth, 10)
  rectFrame(g, m.frame, w, h, FRAME, frameDepth, [0, cy, 0])
  const iw = w - FRAME * 2
  const ih = h - FRAME * 2

  if (style === 'window-fixed') {
    pane(g, m, iw, ih, 0, cy, 0)
  } else if (style === 'window-sliding') {
    const sw = iw * 0.52
    for (const [x, z] of [
      [-iw / 2 + sw / 2, -2.2],
      [iw / 2 - sw / 2, 2.2],
    ] as const) {
      rectFrame(g, m.frame, sw, ih, SASH, 3, [x, cy, z])
      pane(g, m, sw - SASH * 2, ih - SASH * 2, x, cy, z)
    }
  } else {
    // Casement sashes, one per 60 cm or so, each in its own frame.
    const sashes = iw >= 100 ? 2 : 1
    if (sashes === 2) g.add(box(m.frame, [FRAME * 0.8, ih, frameDepth * 0.8], [0, cy, 0]))
    const sw = (iw - (sashes - 1) * FRAME * 0.8) / sashes
    for (let i = 0; i < sashes; i++) {
      const x = -iw / 2 + sw / 2 + i * (sw + FRAME * 0.8)
      rectFrame(g, m.frame, sw, ih, SASH, 4, [x, cy, 0])
      const gw = sw - SASH * 2
      const gh = ih - SASH * 2
      pane(g, m, gw, gh, x, cy, 0)
      if (style === 'window-grid') {
        const cols = Math.max(1, Math.round(gw / 30))
        const rows = Math.max(2, Math.round(gh / 30))
        for (let c = 1; c < cols; c++)
          g.add(box(m.frame, [MUNTIN, gh, 2], [x - gw / 2 + (gw / cols) * c, cy, 0]))
        for (let r = 1; r < rows; r++)
          g.add(box(m.frame, [gw, MUNTIN, 2], [x, cy - gh / 2 + (gh / rows) * r, 0]))
      }
    }
  }
  // An outside sill board, and a narrow one inside.
  g.add(box(m.frame, [w + 8, 3, depth / 2 + 4], [0, y0 - 1.5, depth / 4 + 2]))
  g.add(box(m.frame, [w + 4, 2, depth / 2], [0, y0 - 1, -depth / 4]))
  return g
}

/**
 * The model for an opening, or null for arches (an empty opening).
 * `outsideSign` is +1 when the outside is the wall's right face, -1 for the left face.
 */
export function createOpeningModel(
  o: Opening,
  wallThickness: number,
  materials: MaterialLibrary,
  outsideSign: number,
): THREE.Group | null {
  if (o.kind === 'door') return door(o, wallThickness, materials)
  if (o.kind === 'window') {
    const g = windowModel(o, wallThickness, materials)
    if (outsideSign < 0) g.scale.z = -1
    return g
  }
  return null
}
