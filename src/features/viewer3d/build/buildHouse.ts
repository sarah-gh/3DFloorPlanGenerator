/**
 * Builds the 3D model of the house from the project document and the derived plan geometry:
 * every floor from the ground up to the active one (floors above it are hidden, as in
 * life-simulation build modes), the garden fences and outdoor areas, and the ground.
 *
 * The model is built in centimeters; the root group is scaled to meters for the scene, and each
 * level sits in its own group raised to the level's elevation.
 * The active level's walls are built twice, at full height and cut down, so the viewer can
 * switch walls between "up" and "cut" instantly as the camera moves (see engine/wallDisplay.ts).
 */
import * as THREE from 'three'
import type { Id, Level, Project, Vec2 } from '@/core/model/types'
import { containsPoint } from '@/core/geometry/polygon'
import { storeyHeight } from '@/core/operations/levels'
import { stairFootprint } from '@/core/operations/stairs'
import { getWallsAtNode } from '@/core/model/queries'
import { getAutoRoof } from '@/core/operations/roofs'
import { offsetPolygon } from '@/core/geometry/polygon'
import { add, normalize, perpendicular, scale, sub } from '@/core/geometry/vec2'
import { openingFrame } from '@/core/plan/hitTest'
import { buildRoofShape } from '@/core/plan/roofShape'
import { deriveRooms, detectOutlines, type DerivedRoom } from '@/core/plan/rooms'
import { computeWallOutlines, type WallOutline } from '@/core/plan/wallOutline'
import { resolveWallFinish, wallSideRooms, type WallSideRooms } from '@/core/plan/wallSides'
import { DEFAULTS, FINISHES } from '@/core/model/defaults'
import type { MaterialLibrary } from './materials'
import { MeshBuilder, world } from './meshBuilder'
import { createOpeningModel } from './openingModels'
import { buildRoofGeometry } from './roofMesh'
import { buildWallGeometry } from './wallGeometry'
import { buildFenceGeometry } from './fenceMesh'
import { buildStairGeometry } from './stairMesh'

/** Height of walls in cutaway and walls-down views, in cm. */
export const CUT_HEIGHT = 40
/** Floors sit slightly above the ground to avoid flicker. */
export const FLOOR_LIFT = 2
/** Outdoor areas lie just above the ground and below the floors. */
const AREA_LIFT = 1
const HALF_WALL_HEIGHT = 105
const RAILING_HEIGHT = 100
/** Thickness of the floor slab between storeys, in cm. */
const SLAB = 15
/** Radius of the ground around the house, in cm. */
const GROUND_RADIUS = 6000

/** What a picked 3D object stands for in the plan. */
export interface PickTag {
  kind: 'wall' | 'opening' | 'room' | 'furniture' | 'stair' | 'area'
  id: Id
}

/**
 * Which paintable surface a mesh is. For walls the face comes from the material slot that
 * was hit (WALL_SLOTS); for roofs only slot 0 (the roof surface) is paintable.
 */
export type SurfaceTag = 'wall' | 'floor' | 'ceiling' | 'roof' | 'stair' | 'ground'

const surface = <T extends THREE.Object3D>(object: T, kind: SurfaceTag): T => {
  object.userData.surface = kind
  return object
}

export interface WallEntry {
  wallId: Id
  full: THREE.Mesh
  cut: THREE.Mesh
  openings: THREE.Object3D[]
  /** Wall midpoint in plan coordinates (cm). */
  center: Vec2
  /** Normal pointing to the outside, or null for walls with rooms on both sides or none. */
  outward: Vec2 | null
  /** Normal of the left face, for walls without an outside. */
  normal: Vec2
}

export interface HouseModel {
  root: THREE.Group
  /** Walls of the active level, which the wall display cuts down. */
  walls: WallEntry[]
  roofs: THREE.Object3D[]
  /** Ceilings of the active level. */
  ceilings: THREE.Object3D[]
  /** Bounds of the building in meters (world units). */
  bounds: THREE.Box3
  /** Center of the active level in plan coordinates (cm). */
  center: Vec2
  dispose(): void
}

/** Geometry derived from one level's plan. */
export interface LevelGeometry {
  rooms: readonly DerivedRoom[]
  outlines: ReadonlyMap<Id, WallOutline>
  sides: ReadonlyMap<Id, WallSideRooms>
}

export interface HouseInput {
  project: Project
  activeLevelId: Id
  /** The active level's derived geometry, which the plan store already has. */
  active: LevelGeometry
  materials: MaterialLibrary
}

export function deriveLevelGeometry(level: Level): LevelGeometry {
  const rooms = deriveRooms(level)
  return { rooms, outlines: computeWallOutlines(level), sides: wallSideRooms(level, rooms) }
}

/** Objects of levels other than the active one carry this flag on their level group. */
export const isInactive = (o: THREE.Object3D): boolean => {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.userData.inactive) return true
  return false
}

const tag = (object: THREE.Object3D, pick: PickTag) => {
  object.userData.pick = pick
  return object
}

const effectiveHeight = (kind: string, height: number) =>
  kind === 'half'
    ? Math.min(height, HALF_WALL_HEIGHT)
    : kind === 'railing'
      ? Math.min(height, RAILING_HEIGHT)
      : height

export function buildHouse(input: HouseInput): HouseModel {
  const { project, activeLevelId, materials } = input
  const root = new THREE.Group()
  root.scale.setScalar(0.01)
  const geometries: THREE.BufferGeometry[] = []
  const model: HouseModel = {
    root,
    walls: [],
    roofs: [],
    ceilings: [],
    bounds: new THREE.Box3(),
    center: { x: 0, y: 0 },
    dispose() {
      for (const g of geometries) g.dispose()
    },
  }
  const solids: THREE.Object3D[] = []

  const order = project.levelOrder
  const activeIndex = Math.max(0, order.indexOf(activeLevelId))
  for (let i = 0; i <= activeIndex; i++) {
    const level = project.levels[order[i]!]!
    const active = i === activeIndex
    const group = new THREE.Group()
    group.position.y = level.elevation
    group.userData.levelId = level.id
    if (!active) group.userData.inactive = true
    root.add(group)
    const below = i > 0 ? project.levels[order[i - 1]!]! : null
    buildLevel({
      project,
      level,
      geometry: active ? input.active : deriveLevelGeometry(level),
      // Flights from the floor below come up through this floor.
      stairwells: below ? Object.values(below.stairs).map(stairFootprint) : [],
      slab: below !== null,
      active,
      materials,
      group,
      geometries,
      model,
      solids,
    })
  }

  // Center of the active level, or of the ground floor while the active one is empty.
  const active = project.levels[order[activeIndex]!]!
  const ground = project.levels[order[0]!]!
  const nodes = Object.values(
    Object.keys(active.nodes).length > 0 ? active.nodes : ground.nodes,
  ).map((node) => node.position)
  model.center =
    nodes.length > 0
      ? {
          x: (Math.min(...nodes.map((p) => p.x)) + Math.max(...nodes.map((p) => p.x))) / 2,
          y: (Math.min(...nodes.map((p) => p.y)) + Math.max(...nodes.map((p) => p.y))) / 2,
        }
      : { x: 0, y: 0 }

  // The lawn around the house.
  const lawn = new MeshBuilder(1)
  const c = model.center
  lawn.polygon(
    Array.from({ length: 64 }, (_, k) => {
      const a = (k / 64) * Math.PI * 2
      return world(c.x + Math.cos(a) * GROUND_RADIUS, c.y + Math.sin(a) * GROUND_RADIUS, 0)
    }),
    new THREE.Vector3(0, 1, 0),
    0,
  )
  const lawnGeometry = lawn.build()
  geometries.push(lawnGeometry)
  const lawnMesh = new THREE.Mesh(lawnGeometry, materials.finish(FINISHES.ground))
  lawnMesh.receiveShadow = true
  lawnMesh.raycast = () => {}
  lawnMesh.userData.lawn = true
  root.add(lawnMesh)

  root.updateMatrixWorld(true)
  for (const o of solids) model.bounds.expandByObject(o)
  if (model.bounds.isEmpty()) {
    model.bounds.set(new THREE.Vector3(-2, 0, -2), new THREE.Vector3(2, 2.7, 2))
  }
  return model
}

interface LevelBuild {
  project: Project
  level: Level
  geometry: LevelGeometry
  /** Footprints of stairs arriving from the floor below. */
  stairwells: Vec2[][]
  /** Whether the level stands on a floor slab (every level but the ground floor). */
  slab: boolean
  active: boolean
  materials: MaterialLibrary
  group: THREE.Group
  geometries: THREE.BufferGeometry[]
  model: HouseModel
  /** Objects that make up the building's bounds. */
  solids: THREE.Object3D[]
}

function buildLevel(b: LevelBuild): void {
  const { project, level, materials, group, geometries, model } = b
  const { rooms, outlines, sides } = b.geometry
  const settings = project.settings
  const mesh = (
    g: THREE.BufferGeometry,
    material: THREE.Material | THREE.Material[],
    shadows = true,
  ): THREE.Mesh => {
    geometries.push(g)
    const m = new THREE.Mesh(g, material)
    m.castShadow = shadows
    m.receiveShadow = true
    group.add(m)
    return m
  }

  // Walls and fences.
  for (const wall of Object.values(level.walls)) {
    if (wall.kind === 'fence') {
      const start = level.nodes[wall.startNodeId]!.position
      const end = level.nodes[wall.endNodeId]!.position
      const fence = mesh(
        buildFenceGeometry(start, end, wall.height),
        materials.finish(wall.left ?? FINISHES.fence),
      )
      surface(tag(fence, { kind: 'wall', id: wall.id }), 'wall')
      continue
    }
    const outline = outlines.get(wall.id)
    if (!outline) continue
    const wallSides = sides.get(wall.id)
    const openings = Object.values(level.openings).filter((o) => o.wallId === wall.id)
    const freeStart = getWallsAtNode(level, wall.startNodeId).length === 1
    const freeEnd = getWallsAtNode(level, wall.endNodeId).length === 1
    const isRailing = wall.kind === 'railing'
    const faceMaterials = [
      materials.finish(resolveWallFinish(wall, 'left', wallSides, settings)),
      materials.finish(resolveWallFinish(wall, 'right', wallSides, settings)),
    ]

    const make = (height: number, trim: THREE.Material) => {
      const g = buildWallGeometry({ wall, outline, openings, height, freeStart, freeEnd })
      const m = mesh(g, isRailing ? materials.metal : [...faceMaterials, trim])
      return surface(tag(m, { kind: 'wall', id: wall.id }), 'wall') as THREE.Mesh
    }
    const height = effectiveHeight(wall.kind, wall.height)
    const full = make(height, materials.reveal)
    b.solids.push(full)
    // Only the active level's walls are ever cut down.
    const cut = b.active ? make(Math.min(height, CUT_HEIGHT), materials.wallTop) : null
    if (cut) cut.visible = false

    const d = normalize(sub(outline.end, outline.start))
    const n = perpendicular(d)
    const outsideSide =
      !wallSides?.left && wallSides?.right ? 1 : wallSides?.left && !wallSides.right ? -1 : 0
    const entry: WallEntry = {
      wallId: wall.id,
      full,
      cut: cut ?? full,
      openings: [],
      center: scale(add(outline.start, outline.end), 0.5),
      outward: outsideSide === 0 ? null : scale(n, outsideSide),
      normal: n,
    }

    for (const opening of openings) {
      const opModel = createOpeningModel(
        opening,
        wall.thickness,
        materials,
        outsideSide === 1 ? -1 : 1,
      )
      if (!opModel) continue
      const { center, dir } = openingFrame(level, opening)
      // Local frame: x along the wall, y up, z toward the right face (-n).
      const basis = new THREE.Matrix4().makeBasis(
        new THREE.Vector3(dir.x, 0, dir.y),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(-n.x, 0, -n.y),
      )
      opModel.applyMatrix4(basis)
      opModel.position.set(center.x, 0, center.y)
      opModel.traverse((o) => {
        tag(o, { kind: 'opening', id: opening.id })
        if (o.userData.ownGeometry) geometries.push((o as THREE.Mesh).geometry)
      })
      group.add(opModel)
      entry.openings.push(opModel)
    }
    if (b.active) model.walls.push(entry)
  }

  /** Stairwells that fit inside a polygon, as holes for it. */
  const wellsIn = (polygon: readonly Vec2[]) =>
    b.stairwells.filter((well) => well.every((p) => containsPoint(polygon, p)))

  // The slab under an upper floor: its top and edge, open below so the ceilings show.
  if (b.slab) {
    const thickest = Math.max(
      DEFAULTS.exteriorWallThickness,
      ...Object.values(level.walls).map((w) => w.thickness),
    )
    for (const outline of detectOutlines(level)) {
      const edge = offsetPolygon(outline, thickest / 2)
      const mb = new MeshBuilder(1)
      mb.prism(edge, -SLAB, 0, 0, false, wellsIn(edge))
      b.solids.push(mesh(mb.build(), materials.finish(settings.exteriorFinish)))
    }
  }

  // Floors and ceilings, one per room.
  const ceilingHeight = level.wallHeight
  for (const room of rooms) {
    const floorFinish = room.room?.floor ?? FINISHES.floor
    const floor = new MeshBuilder(1)
    const polygon = room.face.polygon
    floor.polygon(
      polygon.map((p) => world(p.x, p.y, FLOOR_LIFT)),
      new THREE.Vector3(0, 1, 0),
      0,
      wellsIn(polygon).map((well) => well.map((p) => world(p.x, p.y, FLOOR_LIFT))),
    )
    const floorMesh = mesh(floor.build(), materials.finish(floorFinish), false)
    surface(tag(floorMesh, { kind: 'room', id: room.id }), 'floor')

    const ceiling = room.room?.ceiling ?? { enabled: true, finish: FINISHES.ceiling }
    if (ceiling.enabled) {
      const mb = new MeshBuilder(1)
      // One-sided, facing down: visible from inside, invisible from the orbit camera above.
      mb.polygon(
        polygon.map((p) => world(p.x, p.y, ceilingHeight)),
        new THREE.Vector3(0, -1, 0),
        0,
      )
      const ceilingMesh = mesh(mb.build(), materials.finish(ceiling.finish), false)
      surface(tag(ceilingMesh, { kind: 'room', id: room.id }), 'ceiling')
      if (b.active) model.ceilings.push(ceilingMesh)
    }
  }

  // Stairs, climbing to the floor above.
  const rise = storeyHeight(project, level.id)
  for (const stair of Object.values(level.stairs)) {
    const m = mesh(buildStairGeometry(stair, rise), [
      materials.finish(stair.finish),
      materials.metal,
    ])
    surface(tag(m, { kind: 'stair', id: stair.id }), 'stair')
  }

  // Outdoor areas: lawns, patios, paths.
  for (const area of Object.values(level.areas)) {
    const mb = new MeshBuilder(1)
    mb.polygon(
      area.points.map((p) => world(p.x, p.y, AREA_LIFT)),
      new THREE.Vector3(0, 1, 0),
      0,
    )
    const m = mesh(mb.build(), materials.finish(area.finish), false)
    surface(tag(m, { kind: 'area', id: area.id }), 'ground')
  }

  // Roof over each building.
  const roof = getAutoRoof(level)
  if (roof) {
    const thickest = Math.max(
      DEFAULTS.exteriorWallThickness,
      ...Object.values(level.walls).map((w) => w.thickness),
    )
    const baseHeight = Math.max(
      level.wallHeight,
      ...Object.values(level.walls)
        .filter((w) => w.kind === 'full')
        .map((w) => w.height),
    )
    const roofMaterial = materials.finish(roof.finish, { side: THREE.DoubleSide })
    const gableMaterial = materials.finish(settings.exteriorFinish)
    const outlines = detectOutlines(level)
    const pts = outlines.flat()
    const center =
      pts.length > 0
        ? {
            x: (Math.min(...pts.map((p) => p.x)) + Math.max(...pts.map((p) => p.x))) / 2,
            y: (Math.min(...pts.map((p) => p.y)) + Math.max(...pts.map((p) => p.y))) / 2,
          }
        : { x: 0, y: 0 }
    for (const outline of outlines) {
      const shape = buildRoofShape({
        outline: offsetPolygon(outline, thickest / 2),
        baseHeight,
        roof,
      })
      const roofMesh = mesh(buildRoofGeometry(shape, world(center.x, center.y, baseHeight)), [
        roofMaterial,
        gableMaterial,
      ])
      surface(roofMesh, 'roof')
      model.roofs.push(roofMesh)
    }
  }
}
