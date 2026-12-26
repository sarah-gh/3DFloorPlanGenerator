/**
 * Project document model.
 *
 * Conventions:
 * - All lengths are centimeters. All angles are degrees.
 * - Plan coordinates: x grows to the right, y grows downward (screen space of the 2D editor).
 *   The 3D viewer maps plan (x, y) to world (x, z) and uses y for elevation.
 * - Collections are records keyed by id so that lookups are O(1) and ids stay stable.
 * - The document holds only what the user authored. Derived data (room polygons, wall
 *   outlines, roof meshes) is computed from it and never stored.
 */

export type Id = string

export interface Vec2 {
  x: number
  y: number
}

export type UnitSystem = 'metric' | 'imperial'

/** A color plus a material from the catalog, applied to one surface. */
export interface SurfaceFinish {
  materialId: string
  color: string
}

/** A point where walls meet. Walls sharing a node are joined. */
export interface WallNode {
  id: Id
  position: Vec2
}

/**
 * full, half and railing walls enclose rooms. A fence encloses nothing: it is left out of
 * room and building detection, so a fence around the garden does not turn it into a room.
 */
export type WallKind = 'full' | 'half' | 'railing' | 'fence'

/**
 * A straight wall between two nodes.
 * `left` and `right` are the two faces, as seen walking from the start node to the end node.
 * A face set to null uses the project's default finish: the interior finish when a room
 * lies on that side, the exterior finish otherwise.
 */
export interface Wall {
  id: Id
  startNodeId: Id
  endNodeId: Id
  kind: WallKind
  thickness: number
  height: number
  left: SurfaceFinish | null
  right: SurfaceFinish | null
}

export type OpeningKind = 'door' | 'window' | 'arch'

/** A door, window or arch cut into one wall. It moves with its wall. */
export interface Opening {
  id: Id
  wallId: Id
  kind: OpeningKind
  /** Catalog entry for the 3D model. */
  catalogId: string
  /** Distance from the wall's start node to the opening's center, along the wall. */
  offset: number
  width: number
  height: number
  /** Height of the bottom edge above the floor (0 for doors and arches). */
  sillHeight: number
  /** Doors: which end the hinge is on. */
  hingeSide: 'start' | 'end'
  /** Doors: swing toward the wall's left face (false) or right face (true). */
  flipped: boolean
  /** Color of the frame (and window sashes); the style's own when missing. */
  frameColor?: string
  /** Doors: color of the leaf; the style's own when missing. */
  leafColor?: string
}

/**
 * User data for a room. The room polygon itself is derived from the walls; this record
 * is matched to a derived polygon by the polygon that contains `anchor`.
 */
export interface Room {
  id: Id
  name: string
  anchor: Vec2
  floor: SurfaceFinish
  ceiling: {
    enabled: boolean
    finish: SurfaceFinish
  }
}

export interface ItemSize {
  width: number
  depth: number
}

export type RugPattern = 'plain' | 'border' | 'stripes' | 'checks' | 'kilim' | 'medallion'

export interface FurnitureItem {
  id: Id
  catalogId: string
  position: Vec2
  /** Height of the item's base above the level's floor. */
  elevation: number
  rotation: number
  /** Optional color override for the catalog item's main material (a rug's main color). */
  color?: string
  /** Resizable items (rugs): width and depth in cm, in place of the catalog's size. */
  size?: ItemSize
  /** Rugs: the pattern, its second color and whether it is round. */
  pattern?: RugPattern
  accent?: string
  round?: boolean
  /** For lamps: switched off when false (on by default). */
  lightOn?: boolean
}

/**
 * A straight flight of stairs from this level's floor up to the next level's floor.
 * Local frame as for furniture: width along x, length along y; the flight climbs toward
 * -y, so the top step is at the "back".
 */
/** A straight flight, or two flights at a right angle with a square landing between them. */
export type StairShape = 'straight' | 'l'

export interface Stair {
  id: Id
  /** Center of the stairs' bounding box. */
  position: Vec2
  rotation: number
  width: number
  /** Run of the (first) flight, landing included for L-shaped stairs. */
  length: number
  /** Missing means straight. */
  shape?: StairShape
  /** Which way an L-shaped stair turns at the landing, seen climbing. Missing means right. */
  turn?: 'left' | 'right'
  /** Run of the second flight of an L-shaped stair, after the landing. */
  length2?: number
  railing: boolean
  finish: SurfaceFinish
}

/** An outdoor surface on the ground: a lawn, patio, path or deck. */
export interface GroundArea {
  id: Id
  name: string
  points: Vec2[]
  finish: SurfaceFinish
}

export type RoofKind = 'flat' | 'gable' | 'hip' | 'shed'

export interface Roof {
  id: Id
  kind: RoofKind
  /** Footprint polygon. Empty means: use the outline of the level's walls. */
  outline: Vec2[]
  pitch: number
  overhang: number
  thickness: number
  /** Gable and shed roofs: direction of the ridge or slope, in degrees. */
  direction: number
  finish: SurfaceFinish
}

export interface Level {
  id: Id
  name: string
  /** Height of this level's floor above ground. */
  elevation: number
  /** Default height for new walls on this level. */
  wallHeight: number
  nodes: Record<Id, WallNode>
  walls: Record<Id, Wall>
  openings: Record<Id, Opening>
  rooms: Record<Id, Room>
  furniture: Record<Id, FurnitureItem>
  roofs: Record<Id, Roof>
  stairs: Record<Id, Stair>
  areas: Record<Id, GroundArea>
}

/** A reference picture (scan or photo of a plan) shown under the 2D plan for tracing. */
export interface BackgroundImage {
  dataUrl: string
  /** Size of the picture in pixels. */
  width: number
  height: number
  /** Plan position of the picture's top-left corner. */
  position: Vec2
  /** Centimeters per image pixel, set by calibrating against a known length. */
  scale: number
  opacity: number
}

export interface ProjectSettings {
  units: UnitSystem
  defaultWallThickness: number
  exteriorFinish: SurfaceFinish
  interiorFinish: SurfaceFinish
}

export interface Project {
  schemaVersion: number
  id: Id
  name: string
  settings: ProjectSettings
  /** Ordered bottom to top. */
  levelOrder: Id[]
  levels: Record<Id, Level>
  background: BackgroundImage | null
}
