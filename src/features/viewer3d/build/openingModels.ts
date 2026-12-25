/**
 * Procedural door and window models, one per style in core/openings/styles.ts. They are
 * built in the opening's local frame: x along the wall, y up, z across the wall (+z toward
 * the wall's right face). Sizes follow the opening, so a style fits any width and height.
 * Arched and round styles are extruded from the opening's outline (core/openings/shape.ts),
 * so the frame, glass and leaf follow the hole cut into the wall.
 *
 * Meshes with their own geometry (not the shared unit box) are flagged
 * `userData.ownGeometry`, for the caller to dispose.
 */
import * as THREE from 'three'
import type { Opening, Vec2 } from '@/core/model/types'
import { getOpeningStyle } from '@/core/openings/styles'
import { archRise, openingOutline, type OpeningShape } from '@/core/openings/shape'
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

/** A flat shape in the x/y plane (with holes), `depth` thick and centered on z. */
function extrude(
  material: THREE.Material,
  outline: Vec2[],
  holes: Vec2[][],
  depth: number,
  z: number,
): THREE.Mesh {
  const shape = new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x, p.y)))
  for (const h of holes) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p.x, p.y))))
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 1,
  })
  geometry.translate(0, 0, z - depth / 2)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.userData.ownGeometry = true
  mesh.castShadow = material !== undefined && !(material instanceof THREE.MeshPhysicalMaterial)
  mesh.receiveShadow = true
  return mesh
}

const shift = (points: Vec2[], dx: number, dy: number) =>
  points.map((p) => ({ x: p.x + dx, y: p.y + dy }))

/**
 * A frame along an opening's outline, `bar` wide: a closed ring for windows, or open at the
 * bottom (jambs and head only) for doors.
 */
function shapedFrame(
  g: THREE.Group,
  material: THREE.Material,
  shape: OpeningShape,
  w: number,
  h: number,
  bar: number,
  depth: number,
  y0: number,
  closed: boolean,
) {
  const outer = shift(openingOutline(shape, w, h), 0, y0)
  if (closed) {
    const inner = shift(openingOutline(shape, w - bar * 2, h - bar * 2), 0, y0 + bar)
    g.add(extrude(material, outer, [inner], depth, 0))
    return
  }
  const inner = shift(openingOutline(shape, w - bar * 2, h - bar), 0, y0)
  // Outer outline without its bottom edge, then the inner one backwards: a horseshoe.
  const horseshoe = [...outer.slice(1), outer[0]!, inner[0]!, ...inner.slice(1).reverse()]
  g.add(extrude(material, horseshoe, [], depth, 0))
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

function door(o: Opening, depth: number, lib: MaterialLibrary): THREE.Group {
  const g = new THREE.Group()
  const style = getOpeningStyle(o.catalogId, 'door')
  const w = o.width
  const h = o.height
  // Frame and leaf in the opening's own colors.
  const m = Object.create(lib) as MaterialLibrary
  Object.defineProperty(m, 'frame', { value: lib.tinted('frame', o.frameColor) })
  Object.defineProperty(m, 'doorLeaf', { value: lib.tinted('doorLeaf', o.leafColor) })
  // The frame (jambs and head) wraps the wall's thickness.
  const frameDepth = depth + 2
  if (style.shape !== 'rect') {
    return shapedDoor(g, o, style.shape, depth, m)
  }
  g.add(box(m.frame, [FRAME, h, frameDepth], [-w / 2 + FRAME / 2, h / 2, 0]))
  g.add(box(m.frame, [FRAME, h, frameDepth], [w / 2 - FRAME / 2, h / 2, 0]))
  g.add(box(m.frame, [w, FRAME, frameDepth], [0, h - FRAME / 2, 0]))

  const lw = w - FRAME * 2
  const lh = h - FRAME
  // A swinging leaf sits flush with the face it opens toward.
  const z = (o.flipped ? 1 : -1) * (depth / 2 - LEAF_DEPTH / 2 - 1)
  const hingeSign = o.hingeSide === 'start' ? -1 : 1

  if (style.id === 'door-barn') return barnDoor(g, o, depth, m)

  if (style.id === 'door-sliding') {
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

  if (style.id === 'door-double') {
    const half = lw / 2
    for (const side of [-1, 1]) {
      const x = side * (half / 2)
      glazedLeaf(g, m, half - 0.5, lh, x, z, true)
      handles(g, m, side * 7, z, side)
    }
    return g
  }

  // Glass above the door, under a transom bar.
  let leafH = lh
  if (style.id === 'door-transom') {
    const top = Math.min(45, lh * 0.2)
    leafH = lh - top - FRAME
    g.add(box(m.frame, [lw, FRAME, frameDepth], [0, leafH + FRAME / 2, 0]))
    pane(g, m, lw, top, 0, leafH + FRAME + top / 2, 0)
  }
  // Glass panels either side of a narrower leaf.
  let leafW = lw
  if (style.id === 'door-sidelights') {
    leafW = Math.min(95, lw * 0.6)
    const sideW = (lw - leafW) / 2 - FRAME
    for (const s of [-1, 1]) {
      const x = s * (leafW / 2 + FRAME / 2)
      g.add(box(m.frame, [FRAME, lh, frameDepth], [x, lh / 2, 0]))
      const cx = s * (leafW / 2 + FRAME + sideW / 2)
      g.add(box(m.frame, [sideW, 20, LEAF_DEPTH], [cx, 10, 0]))
      pane(g, m, sideW, lh - 20, cx, 20 + (lh - 20) / 2, 0)
    }
  }

  if (style.id === 'door-glazed') {
    glazedLeaf(g, m, leafW, leafH, 0, z, false)
  } else {
    g.add(box(m.doorLeaf, [leafW, leafH, LEAF_DEPTH], [0, leafH / 2, z]))
    if (style.id !== 'door-flush') panels(g, m, leafW, leafH, 0, z)
  }
  const handleX = -hingeSign * (leafW / 2 - 8)
  handles(g, m, handleX, z, hingeSign)
  return g
}

/** An arched door: a frame along the arch and a plank leaf cut to it, with iron straps. */
function shapedDoor(
  g: THREE.Group,
  o: Opening,
  shape: OpeningShape,
  depth: number,
  m: MaterialLibrary,
): THREE.Group {
  const w = o.width
  const h = o.height
  shapedFrame(g, m.frame, shape, w, h, FRAME, depth + 2, 0, false)
  const lw = w - FRAME * 2
  const lh = h - FRAME
  const z = (o.flipped ? 1 : -1) * (depth / 2 - LEAF_DEPTH / 2 - 1)
  g.add(extrude(m.doorLeaf, openingOutline(shape, lw, lh), [], LEAF_DEPTH, z))
  // Plank joints, as thin grooves on both faces.
  const planks = Math.max(3, Math.round(lw / 14))
  const spring = lh - archRise(lw, lh)
  for (let i = 1; i < planks; i++) {
    const x = -lw / 2 + (lw / planks) * i
    // How high this joint reaches under the arch.
    const t = (2 * x) / lw
    const top = spring + archRise(lw, lh) * Math.sqrt(Math.max(0, 1 - t * t)) - 3
    for (const s of [-1, 1])
      g.add(box(m.frame, [0.8, top - 3, 0.6], [x, top / 2 + 1.5, z + s * (LEAF_DEPTH / 2 + 0.2)]))
  }
  for (const y of [lh * 0.2, Math.min(spring, lh * 0.7)]) {
    for (const s of [-1, 1])
      g.add(box(m.metal, [lw * 0.8, 4, 0.8], [0, y, z + s * (LEAF_DEPTH / 2 + 0.4)]))
  }
  const hingeSign = o.hingeSide === 'start' ? -1 : 1
  handles(g, m, -hingeSign * (lw / 2 - 10), z, hingeSign)
  return g
}

/** A barn door: a braced plank leaf hanging from a rail on the face it opens toward. */
function barnDoor(g: THREE.Group, o: Opening, depth: number, m: MaterialLibrary): THREE.Group {
  const w = o.width
  const h = o.height
  const s = o.flipped ? 1 : -1
  const z = s * (depth / 2 + LEAF_DEPTH / 2 + 1.5)
  const lw = w + 8
  const lh = h + 4
  g.add(box(m.doorLeaf, [lw, lh, LEAF_DEPTH], [0, lh / 2, z]))
  // Frame on the outer face: top, bottom and a diagonal brace.
  const fz = z + s * (LEAF_DEPTH / 2 + 1)
  g.add(box(m.doorLeaf, [lw, 12, 2], [0, lh - 8, fz]))
  g.add(box(m.doorLeaf, [lw, 12, 2], [0, 10, fz]))
  const brace = box(m.doorLeaf, [Math.hypot(lw - 12, lh - 30), 10, 2], [0, lh / 2, fz])
  brace.rotation.z = Math.atan2(lh - 30, lw - 12) * (o.hingeSide === 'start' ? 1 : -1)
  g.add(brace)
  // The rail over the opening and the side it slides to.
  const slide = o.hingeSide === 'start' ? -1 : 1
  g.add(box(m.metal, [w * 2 + 10, 3, 2], [(slide * w) / 2, lh + 6, z]))
  for (const x of [-lw / 3, lw / 3]) g.add(box(m.metal, [3, 14, 1.5], [x, lh, z + s * 1.5]))
  g.add(box(m.metal, [2.5, 30, 2.5], [-slide * (lw / 2 - 10), 100, z + s * (LEAF_DEPTH / 2 + 3)]))
  // A plain casing around the opening.
  g.add(box(m.frame, [FRAME, h, depth + 2], [-w / 2 + FRAME / 2, h / 2, 0]))
  g.add(box(m.frame, [FRAME, h, depth + 2], [w / 2 - FRAME / 2, h / 2, 0]))
  g.add(box(m.frame, [w, FRAME, depth + 2], [0, h - FRAME / 2, 0]))
  return g
}

function windowModel(o: Opening, depth: number, lib: MaterialLibrary): THREE.Group {
  const g = new THREE.Group()
  const def = getOpeningStyle(o.catalogId, 'window')
  const style = def.id
  const w = o.width
  const h = o.height
  const y0 = o.sillHeight
  const cy = y0 + h / 2
  const frameDepth = Math.min(depth, 10)
  const m = Object.create(lib) as MaterialLibrary
  Object.defineProperty(m, 'frame', { value: lib.tinted('frame', o.frameColor) })
  const iw = w - FRAME * 2
  const ih = h - FRAME * 2

  if (def.shape !== 'rect') {
    shapedFrame(g, m.frame, def.shape, w, h, FRAME, frameDepth, y0, true)
    const inner = shift(openingOutline(def.shape, iw, ih), 0, y0 + FRAME)
    const glass = extrude(m.glass, inner, [], 0.8, 0)
    glass.castShadow = false
    g.add(glass)
    // Glazing bars: a cross in round windows; a mullion and the arch's spring line in arched.
    g.add(box(m.frame, [MUNTIN * 2, ih, 3], [0, cy, 0]))
    const barY = def.shape === 'round' ? cy : y0 + FRAME + ih - archRise(iw, ih)
    g.add(box(m.frame, [iw, MUNTIN * 2, 3], [0, barY, 0]))
  } else {
    rectFrame(g, m.frame, w, h, FRAME, frameDepth, [0, cy, 0])
  }

  if (def.shape !== 'rect') {
    // Done: no sashes.
  } else if (style === 'window-fixed') {
    pane(g, m, iw, ih, 0, cy, 0)
  } else if (style === 'window-full') {
    // Tall fixed panes between mullions about a meter apart.
    const panes = Math.max(1, Math.round(iw / 100))
    const pw = (iw - (panes - 1) * FRAME) / panes
    for (let i = 0; i < panes; i++) {
      const x = -iw / 2 + pw / 2 + i * (pw + FRAME)
      pane(g, m, pw, ih, x, cy, 0)
      if (i > 0) g.add(box(m.frame, [FRAME, ih, frameDepth], [x - pw / 2 - FRAME / 2, cy, 0]))
    }
  } else if (style === 'window-transom') {
    // Casements under a fixed top light.
    const top = Math.min(45, ih * 0.3)
    const lowH = ih - top - FRAME
    const lowY = y0 + FRAME + lowH / 2
    g.add(box(m.frame, [iw, FRAME, frameDepth], [0, y0 + FRAME + lowH + FRAME / 2, 0]))
    pane(g, m, iw, top, 0, y0 + h - FRAME - top / 2, 0)
    const sashes = iw >= 100 ? 2 : 1
    if (sashes === 2) g.add(box(m.frame, [FRAME * 0.8, lowH, frameDepth * 0.8], [0, lowY, 0]))
    const sw = (iw - (sashes - 1) * FRAME * 0.8) / sashes
    for (let i = 0; i < sashes; i++) {
      const x = -iw / 2 + sw / 2 + i * (sw + FRAME * 0.8)
      rectFrame(g, m.frame, sw, lowH, SASH, 4, [x, lowY, 0])
      pane(g, m, sw - SASH * 2, lowH - SASH * 2, x, lowY, 0)
    }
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
  // An outside sill board, and a narrow one inside (not for windows down to the floor, or
  // round ones).
  if (y0 > 5 && def.shape !== 'round') {
    g.add(box(m.frame, [w + 8, 3, depth / 2 + 4], [0, y0 - 1.5, depth / 4 + 2]))
    g.add(box(m.frame, [w + 4, 2, depth / 2], [0, y0 - 1, -depth / 4]))
  }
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
