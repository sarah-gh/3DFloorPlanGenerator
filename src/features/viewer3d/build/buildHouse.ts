/**
 * Builds the 3D model of one level from the project document and the derived plan geometry.
 *
 * The model is built in centimeters; the root group is scaled to meters for the scene.
 * Every wall is built twice, at full height and cut down, so the viewer can switch walls
 * between "up" and "cut" instantly as the camera moves (see engine/wallDisplay.ts).
 */
import * as THREE from 'three'
import type { Id, Level, Project, Vec2 } from '@/core/model/types'
import { getWallsAtNode } from '@/core/model/queries'
import { getAutoRoof } from '@/core/operations/roofs'
import { offsetPolygon } from '@/core/geometry/polygon'
import { add, normalize, perpendicular, scale, sub } from '@/core/geometry/vec2'
import { openingFrame } from '@/core/plan/hitTest'
import { buildRoofShape } from '@/core/plan/roofShape'
import { detectOutlines, type DerivedRoom } from '@/core/plan/rooms'
import type { WallOutline } from '@/core/plan/wallOutline'
import { resolveWallFinish, type WallSideRooms } from '@/core/plan/wallSides'
import { DEFAULTS, FINISHES } from '@/core/model/defaults'
import type { MaterialLibrary } from './materials'
import { MeshBuilder, world } from './meshBuilder'
import { createOpeningModel } from './openingModels'
import { buildRoofGeometry } from './roofMesh'
import { buildWallGeometry } from './wallGeometry'

/** Height of walls in cutaway and walls-down views, in cm. */
export const CUT_HEIGHT = 40
/** Floors sit slightly above the ground to avoid flicker. */
export const FLOOR_LIFT = 2
const HALF_WALL_HEIGHT = 105
const RAILING_HEIGHT = 100

/** What a picked 3D object stands for in the plan. */
export interface PickTag {
  kind: 'wall' | 'opening' | 'room' | 'furniture'
  id: Id
}

/**
 * Which paintable surface a mesh is. For walls the face comes from the material slot that
 * was hit (WALL_SLOTS); for roofs only slot 0 (the roof surface) is paintable.
 */
export type SurfaceTag = 'wall' | 'floor' | 'ceiling' | 'roof'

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
  walls: WallEntry[]
  roofs: THREE.Object3D[]
  ceilings: THREE.Object3D[]
  /** Bounds of the building in meters (world units). */
  bounds: THREE.Box3
  /** Building center in plan coordinates (cm). */
  center: Vec2
  dispose(): void
}

export interface HouseInput {
  project: Project
  level: Level
  rooms: readonly DerivedRoom[]
  outlines: ReadonlyMap<Id, WallOutline>
  sides: ReadonlyMap<Id, WallSideRooms>
  materials: MaterialLibrary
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
  const { project, level, rooms, outlines, sides, materials } = input
  const settings = project.settings
  const root = new THREE.Group()
  root.scale.setScalar(0.01)
  const geometries: THREE.BufferGeometry[] = []
  const walls: WallEntry[] = []
  const roofs: THREE.Object3D[] = []
  const ceilings: THREE.Object3D[] = []

  // Walls.
  for (const wall of Object.values(level.walls)) {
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
      geometries.push(g)
      const mesh = new THREE.Mesh(g, isRailing ? materials.metal : [...faceMaterials, trim])
      mesh.castShadow = true
      mesh.receiveShadow = true
      return surface(tag(mesh, { kind: 'wall', id: wall.id }), 'wall') as THREE.Mesh
    }
    const height = effectiveHeight(wall.kind, wall.height)
    const full = make(height, materials.reveal)
    const cut = make(Math.min(height, CUT_HEIGHT), materials.wallTop)
    cut.visible = false
    root.add(full, cut)

    const d = normalize(sub(outline.end, outline.start))
    const n = perpendicular(d)
    const outsideSide =
      !wallSides?.left && wallSides?.right ? 1 : wallSides?.left && !wallSides.right ? -1 : 0
    const entry: WallEntry = {
      wallId: wall.id,
      full,
      cut,
      openings: [],
      center: scale(add(outline.start, outline.end), 0.5),
      outward: outsideSide === 0 ? null : scale(n, outsideSide),
      normal: n,
    }

    for (const opening of openings) {
      const model = createOpeningModel(
        opening,
        wall.thickness,
        materials,
        outsideSide === 1 ? -1 : 1,
      )
      if (!model) continue
      const { center, dir } = openingFrame(level, opening)
      // Local frame: x along the wall, y up, z toward the right face (-n).
      const basis = new THREE.Matrix4().makeBasis(
        new THREE.Vector3(dir.x, 0, dir.y),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(-n.x, 0, -n.y),
      )
      model.applyMatrix4(basis)
      model.position.set(center.x, 0, center.y)
      model.traverse((o) => tag(o, { kind: 'opening', id: opening.id }))
      root.add(model)
      entry.openings.push(model)
    }
    walls.push(entry)
  }

  // Floors and ceilings, one per room.
  const ceilingHeight = level.wallHeight
  for (const room of rooms) {
    const floorFinish = room.room?.floor ?? FINISHES.floor
    const floor = new MeshBuilder(1)
    floor.polygon(
      room.face.polygon.map((p) => world(p.x, p.y, FLOOR_LIFT)),
      new THREE.Vector3(0, 1, 0),
      0,
    )
    const floorGeometry = floor.build()
    geometries.push(floorGeometry)
    const floorMesh = new THREE.Mesh(floorGeometry, materials.finish(floorFinish))
    floorMesh.receiveShadow = true
    root.add(surface(tag(floorMesh, { kind: 'room', id: room.id }), 'floor'))

    const ceiling = room.room?.ceiling ?? { enabled: true, finish: FINISHES.ceiling }
    if (ceiling.enabled) {
      const mb = new MeshBuilder(1)
      // One-sided, facing down: visible from inside, invisible from the orbit camera above.
      mb.polygon(
        room.face.polygon.map((p) => world(p.x, p.y, ceilingHeight)),
        new THREE.Vector3(0, -1, 0),
        0,
      )
      const g = mb.build()
      geometries.push(g)
      const mesh = new THREE.Mesh(g, materials.finish(ceiling.finish))
      mesh.receiveShadow = true
      root.add(surface(tag(mesh, { kind: 'room', id: room.id }), 'ceiling'))
      ceilings.push(mesh)
    }
  }

  // Building center and bounds (before the roof, so the roof does not shift the camera target).
  const nodes = Object.values(level.nodes).map((node) => node.position)
  const center =
    nodes.length > 0
      ? {
          x: (Math.min(...nodes.map((p) => p.x)) + Math.max(...nodes.map((p) => p.x))) / 2,
          y: (Math.min(...nodes.map((p) => p.y)) + Math.max(...nodes.map((p) => p.y))) / 2,
        }
      : { x: 0, y: 0 }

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
    for (const outline of detectOutlines(level)) {
      const shape = buildRoofShape({
        outline: offsetPolygon(outline, thickest / 2),
        baseHeight,
        roof,
      })
      const g = buildRoofGeometry(shape, world(center.x, center.y, baseHeight))
      geometries.push(g)
      const mesh = new THREE.Mesh(g, [roofMaterial, gableMaterial])
      mesh.castShadow = true
      mesh.receiveShadow = true
      root.add(surface(mesh, 'roof'))
      roofs.push(mesh)
    }
  }

  root.updateMatrixWorld(true)
  const bounds = new THREE.Box3()
  for (const w of walls) bounds.expandByObject(w.full)
  if (bounds.isEmpty()) bounds.set(new THREE.Vector3(-2, 0, -2), new THREE.Vector3(2, 2.7, 2))

  return {
    root,
    walls,
    roofs,
    ceilings,
    bounds,
    center,
    dispose() {
      for (const g of geometries) g.dispose()
    },
  }
}
