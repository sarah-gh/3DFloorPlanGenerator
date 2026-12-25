/**
 * The materials a surface can be finished with.
 *
 * A `SurfaceFinish` is a material id plus a color. What the color means depends on the
 * material:
 * - **Colorable** materials (paint, plaster, stucco, concrete, carpet): the color is the
 *   color of the surface. Textured ones take only relief and roughness from the texture.
 * - **Natural** materials (brick, stone, wood, tile, roofing): the color is a tint over the
 *   real look. White (`NATURAL`) shows the material as it is.
 *
 * Textures come from Poly Haven (CC0); see public/assets/textures/polyhaven/credits.json.
 */

/** `ground` is outdoor areas: lawns, patios, paths. */
export type SurfaceKind = 'wall' | 'floor' | 'ceiling' | 'roof' | 'ground'

export type MaterialCategory =
  | 'paint'
  | 'plaster'
  | 'brick'
  | 'stone'
  | 'wood'
  | 'tile'
  | 'concrete'
  | 'carpet'
  | 'roofing'
  | 'ground'

export interface MaterialDef {
  id: string
  name: string
  category: MaterialCategory
  /** Surfaces this material is offered for. */
  surfaces: readonly SurfaceKind[]
  /** True when the finish color is the surface color; false when it is a tint. */
  colorable: boolean
  /** Color a new finish with this material starts with. */
  defaultColor: string
  /** Average color of the texture (or the plain color), for 2D fills and thumbnails. */
  swatch: string
  roughness: number
  texture?: {
    /** Folder under /assets/textures/ holding color.jpg, normal.jpg and arm.jpg. */
    path: string
    /** Real-world size of one texture tile, in centimeters. */
    size: number
  }
}

/** Tint that shows a natural material as it is. */
export const NATURAL = '#ffffff'

const ph = (id: string, size: number) => ({ path: `polyhaven/${id}`, size })

const WALLS = ['wall'] as const
const FLOORS = ['floor'] as const
const WALLS_FLOORS = ['wall', 'floor'] as const
const WALLS_FLOORS_GROUND = ['wall', 'floor', 'ground'] as const
const FLOORS_GROUND = ['floor', 'ground'] as const
const ALL = ['wall', 'floor', 'ceiling', 'roof'] as const

export const MATERIALS: readonly MaterialDef[] = [
  // Colorable
  {
    id: 'paint',
    name: 'Paint',
    category: 'paint',
    surfaces: ALL,
    colorable: true,
    defaultColor: '#f4f2ee',
    swatch: '#f4f2ee',
    roughness: 0.9,
  },
  {
    id: 'paint-gloss',
    name: 'Gloss paint',
    category: 'paint',
    surfaces: ALL,
    colorable: true,
    defaultColor: '#f4f2ee',
    swatch: '#f4f2ee',
    roughness: 0.35,
  },
  {
    id: 'plaster',
    name: 'Plaster',
    category: 'plaster',
    surfaces: ['wall', 'ceiling'],
    colorable: true,
    defaultColor: '#ece6dc',
    swatch: '#8e887b',
    roughness: 0.95,
    texture: ph('white_plaster_02', 100),
  },
  {
    id: 'stucco',
    name: 'Stucco',
    category: 'plaster',
    surfaces: ['wall', 'ceiling'],
    colorable: true,
    defaultColor: '#e8e2d6',
    swatch: '#d8d3d0',
    roughness: 0.95,
    texture: ph('white_stucco', 200),
  },
  {
    id: 'concrete',
    name: 'Concrete',
    category: 'concrete',
    surfaces: WALLS_FLOORS_GROUND,
    colorable: true,
    defaultColor: '#a7a399',
    swatch: '#8d8670',
    roughness: 0.9,
    texture: ph('concrete_wall_008', 271),
  },
  {
    id: 'terrazzo',
    name: 'Terrazzo',
    category: 'tile',
    surfaces: WALLS_FLOORS,
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#8b6f59',
    roughness: 0.5,
    texture: ph('terrazzo_tiles', 200),
  },
  {
    id: 'carpet',
    name: 'Carpet',
    category: 'carpet',
    surfaces: FLOORS,
    colorable: true,
    defaultColor: '#8c8a84',
    swatch: '#8c8a84',
    roughness: 1,
  },
  // Natural: brick and stone
  {
    id: 'brick-red',
    name: 'Red brick',
    category: 'brick',
    surfaces: WALLS_FLOORS_GROUND,
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#6d5851',
    roughness: 0.9,
    texture: ph('red_brick_03', 100),
  },
  {
    id: 'brick-old',
    name: 'Old brick',
    category: 'brick',
    surfaces: WALLS,
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#694e40',
    roughness: 0.9,
    texture: ph('brick_wall_001', 300),
  },
  {
    id: 'sandstone-bricks',
    name: 'Sandstone blocks',
    category: 'stone',
    surfaces: WALLS,
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#b4a288',
    roughness: 0.9,
    texture: ph('white_sandstone_bricks_03', 200),
  },
  {
    id: 'stone-rustic',
    name: 'Rustic stone',
    category: 'stone',
    surfaces: WALLS,
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#8a765e',
    roughness: 0.9,
    texture: ph('rustic_stone_wall_02', 150),
  },
  // Natural: wood
  {
    id: 'wood-boards',
    name: 'Weathered boards',
    category: 'wood',
    surfaces: WALLS,
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#6c655b',
    roughness: 0.8,
    texture: ph('brown_planks_03', 100),
  },
  {
    id: 'wood-laminate',
    name: 'Light oak',
    category: 'wood',
    surfaces: WALLS_FLOORS,
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#9c8165',
    roughness: 0.6,
    texture: ph('laminate_floor_02', 170),
  },
  {
    id: 'wood-planks',
    name: 'Walnut planks',
    category: 'wood',
    surfaces: WALLS_FLOORS_GROUND,
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#73543b',
    roughness: 0.6,
    texture: ph('plank_flooring', 134),
  },
  {
    id: 'wood-parquet',
    name: 'Herringbone parquet',
    category: 'wood',
    surfaces: FLOORS,
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#a56736',
    roughness: 0.55,
    texture: ph('diagonal_parquet', 236),
  },
  {
    id: 'wood-dark',
    name: 'Dark planks',
    category: 'wood',
    surfaces: WALLS_FLOORS,
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#544b40',
    roughness: 0.7,
    texture: ph('dark_wooden_planks', 200),
  },
  // Natural: tile
  {
    id: 'tile-checker',
    name: 'Checker tiles',
    category: 'tile',
    surfaces: WALLS_FLOORS,
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#7d726e',
    roughness: 0.4,
    texture: ph('floor_tiles_06', 300),
  },
  {
    id: 'marble',
    name: 'Marble slabs',
    category: 'stone',
    surfaces: WALLS_FLOORS,
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#b19d7a',
    roughness: 0.3,
    texture: ph('marble_01', 150),
  },
  {
    id: 'tile-terracotta',
    name: 'Terracotta tiles',
    category: 'tile',
    surfaces: FLOORS_GROUND,
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#4f271a',
    roughness: 0.6,
    texture: ph('terracotta_floor_tiles', 208),
  },
  {
    id: 'tile-diagonal',
    name: 'Diagonal tiles',
    category: 'tile',
    surfaces: WALLS_FLOORS,
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#ac9986',
    roughness: 0.4,
    texture: ph('interior_tiles', 190),
  },
  // Natural: roofing
  {
    id: 'roof-clay',
    name: 'Clay tiles',
    category: 'roofing',
    surfaces: ['roof'],
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#97532e',
    roughness: 0.75,
    texture: ph('clay_roof_tiles_02', 250),
  },
  {
    id: 'roof-slate',
    name: 'Slate',
    category: 'roofing',
    surfaces: ['roof'],
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#948979',
    roughness: 0.7,
    texture: ph('roof_slates_02', 300),
  },
  {
    id: 'roof-grey-tiles',
    name: 'Grey tiles',
    category: 'roofing',
    surfaces: ['roof'],
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#797b7a',
    roughness: 0.7,
    texture: ph('grey_roof_tiles_02', 150),
  },
  {
    id: 'roof-metal',
    name: 'Corrugated metal',
    category: 'roofing',
    surfaces: ['roof', 'wall'],
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#abb3af',
    roughness: 0.45,
    texture: ph('corrugated_iron', 112),
  },

  // Outdoor ground
  {
    id: 'grass',
    name: 'Grass',
    category: 'ground',
    surfaces: ['ground'],
    // The scanned lawn is brownish; its relief under a chosen green reads better as grass.
    colorable: true,
    defaultColor: '#7ea657',
    swatch: '#7ea657',
    roughness: 0.95,
    texture: ph('leafy_grass', 200),
  },
  {
    id: 'gravel',
    name: 'Gravel',
    category: 'ground',
    surfaces: ['ground'],
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#aea99e',
    roughness: 0.95,
    texture: ph('gravel_floor_02', 200),
  },
  {
    id: 'soil',
    name: 'Garden soil',
    category: 'ground',
    surfaces: ['ground'],
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#5e4630',
    roughness: 1,
    texture: ph('farm_soil', 200),
  },
  {
    id: 'mulch',
    name: 'Bark mulch',
    category: 'ground',
    surfaces: ['ground'],
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#6a4a2e',
    roughness: 1,
    texture: ph('yellow_flower_mulch', 200),
  },
  {
    id: 'paving',
    name: 'Hexagonal paving',
    category: 'ground',
    surfaces: FLOORS_GROUND,
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#ab9c86',
    roughness: 0.85,
    texture: ph('hexagonal_concrete_paving', 160),
  },
  {
    id: 'cobblestone',
    name: 'Cobblestone',
    category: 'ground',
    surfaces: FLOORS_GROUND,
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#91836c',
    roughness: 0.85,
    texture: ph('cobblestone_floor_04', 150),
  },
  {
    id: 'pavers',
    name: 'Brick pavers',
    category: 'ground',
    surfaces: FLOORS_GROUND,
    colorable: false,
    defaultColor: NATURAL,
    swatch: '#816f61',
    roughness: 0.85,
    texture: ph('pavement_03', 200),
  },
]

export const CATEGORY_LABELS: Record<MaterialCategory, string> = {
  paint: 'Paint',
  plaster: 'Plaster',
  brick: 'Brick',
  stone: 'Stone',
  wood: 'Wood',
  tile: 'Tile',
  concrete: 'Concrete',
  carpet: 'Carpet',
  roofing: 'Roofing',
  ground: 'Outdoor',
}

const BY_ID = new Map(MATERIALS.map((m) => [m.id, m]))

/** The material for an id. Unknown ids (from older files) are shown as plain paint. */
export function getMaterial(id: string): MaterialDef {
  return BY_ID.get(id) ?? BY_ID.get('paint')!
}

export const materialsFor = (surface: SurfaceKind) =>
  MATERIALS.filter((m) => m.surfaces.includes(surface))

/** The color a finish shows on average: what 2D fills and swatches use. */
export function finishDisplayColor(finish: { materialId: string; color: string }): string {
  const m = getMaterial(finish.materialId)
  if (m.colorable) return finish.color
  return multiplyHex(m.swatch, finish.color)
}

/** Multiplies two #rrggbb colors channel by channel (a tint). */
export function multiplyHex(a: string, b: string): string {
  const ca = parseHex(a)
  const cb = parseHex(b)
  return toHex(ca.map((v, i) => Math.round((v * cb[i]!) / 255)))
}

export const parseHex = (hex: string): number[] => {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) || 0)
}

const toHex = (c: number[]) =>
  '#' + c.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')
