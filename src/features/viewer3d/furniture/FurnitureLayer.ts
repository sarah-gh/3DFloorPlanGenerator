/**
 * Furniture in the 3D view, kept apart from the house model so moving a chair does not
 * rebuild the walls. Items are matched by id: moving one only changes its transform.
 *
 * World units are meters; plan positions are cm. Plan rotation turns clockwise on screen,
 * which is a negative turn around the world's up axis.
 */
import * as THREE from 'three'
import { LAMP_COLOR, footprintSize, getFurniture } from '@/core/furniture/catalog'
import type { FurnitureItem, Id } from '@/core/model/types'
import type { FurnitureGhost } from '@/stores/furniture'
import { FLOOR_LIFT, type PickTag } from '../build/buildHouse'
import { loadFurnitureModel } from './modelCache'
import { applyColor } from './recolor'
import { buildRug, disposeRug } from './rugMesh'
import { getRugPreset, rugKey, rugStyle } from '@/core/furniture/rugs'

interface Entry {
  group: THREE.Group
  catalogId: string
  /** A lamp's light and glowing bulb, if the item is a lamp. */
  lamp: THREE.Group | null
  lightOn: boolean
  /** The loaded model (not for rugs), to recolor. */
  model: THREE.Object3D | null
  color: string | null
  /** For rugs: what their picture was drawn from. */
  rugKey: string | null
}

/**
 * At most this many lamps give off real light at once (each one costs every surface's
 * shader); the others still glow. Lamps nearer the start of the list win.
 */
const MAX_LIGHTS = 16
/** The first lamps also cast shadows, so walls stop their light (six shadow renders each). */
const MAX_SHADOWS = 4
/** How far (m) a lamp's light reaches. */
const LAMP_RANGE = 6

const bulbGeometry = new THREE.SphereGeometry(0.035, 12, 8)
const bulbMaterials = new Map<string, THREE.MeshBasicMaterial>()
function bulbMaterial(color: string) {
  let m = bulbMaterials.get(color)
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.5) })
    m.toneMapped = false
    bulbMaterials.set(color, m)
  }
  return m
}

/** The light and bulb of a lamp, in the item's frame (m). */
function makeLamp(catalogId: string): THREE.Group | null {
  const light = getFurniture(catalogId)?.light
  if (!light) return null
  const color = light.color ?? LAMP_COLOR
  const lamp = new THREE.Group()
  lamp.name = 'lamp'
  lamp.position.set(light.at[0] / 100, light.at[2] / 100, light.at[1] / 100)
  const point = new THREE.PointLight(color, light.power, LAMP_RANGE, 2)
  point.name = 'lamp light'
  point.userData.power = light.power
  point.shadow.mapSize.set(512, 512)
  point.shadow.bias = -0.002
  point.shadow.camera.near = 0.05
  const bulb = new THREE.Mesh(bulbGeometry, bulbMaterial(color))
  bulb.raycast = () => {}
  lamp.add(point, bulb)
  return lamp
}

const placeholderMaterial = new THREE.MeshStandardMaterial({
  color: '#b8b2a7',
  transparent: true,
  opacity: 0.5,
})

/** A see-through box of the item's size, shown until its model has loaded. */
function placeholder(catalogId: string): THREE.Mesh {
  const { width, depth, height } = footprintSize(catalogId)
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(width / 100, height / 100, depth / 100),
    placeholderMaterial,
  )
  box.position.y = height / 200
  box.userData.placeholder = true
  return box
}

function setPose(
  group: THREE.Object3D,
  item: Pick<FurnitureItem, 'position' | 'rotation'>,
  elevation: number,
) {
  group.position.set(item.position.x / 100, (elevation + FLOOR_LIFT) / 100, item.position.y / 100)
  group.rotation.y = (-item.rotation * Math.PI) / 180
}

export class FurnitureLayer {
  readonly root = new THREE.Group()
  private readonly entries = new Map<Id, Entry>()
  private ghost: { group: THREE.Group; catalogId: string; materials: THREE.Material[] } | null =
    null
  /** Whether the ghost should look blocked, and whether its materials are tinted so. */
  private ghostBlocked = false
  private ghostTinted = false
  private disposed = false
  /** Models still loading (an export waits for them). */
  loading = 0

  /** Called when something changed that needs a new frame. */
  constructor(private readonly onChange: () => void) {
    this.root.name = 'furniture'
  }

  /**
   * Makes the scene show exactly these items. `floorOf` gives the elevation of the floor each
   * item stands on (its level's), in cm.
   */
  /** How strongly lamps shine (1 at night; less by day, when the eye is used to the sun). */
  private lampLevel = 1

  setLampLevel(level: number) {
    if (level === this.lampLevel) return
    this.lampLevel = level
    for (const entry of this.entries.values()) {
      const point = entry.lamp?.getObjectByName('lamp light') as THREE.PointLight | undefined
      if (point) point.intensity = point.userData.power * level
    }
    this.onChange()
  }

  sync(items: readonly FurnitureItem[], floorOf: (item: FurnitureItem) => number = () => 0) {
    let lights = 0
    const seen = new Set<Id>()
    for (const item of items) {
      seen.add(item.id)
      let entry = this.entries.get(item.id)
      if (entry && entry.catalogId !== item.catalogId) {
        this.remove(item.id)
        entry = undefined
      }
      if (!entry) {
        const group = new THREE.Group()
        group.userData.pick = { kind: 'furniture', id: item.id } satisfies PickTag
        group.userData.catalogId = item.catalogId
        this.root.add(group)
        entry = {
          group,
          catalogId: item.catalogId,
          lamp: makeLamp(item.catalogId),
          lightOn: true,
          model: null,
          color: item.color ?? null,
          rugKey: null,
        }
        this.entries.set(item.id, entry)
        if (!getRugPreset(item.catalogId)) this.fill(entry)
      }
      const rug = rugStyle(item)
      if (rug) {
        const { width, depth } = footprintSize(item.catalogId, item.size)
        const key = rugKey(rug, width, depth)
        if (entry.rugKey !== key) {
          disposeRug(entry.group)
          entry.group.clear()
          entry.group.add(buildRug(rug, width, depth))
          entry.rugKey = key
        }
      } else if (entry.color !== (item.color ?? null)) {
        entry.color = item.color ?? null
        if (entry.model) applyColor(entry.catalogId, entry.model, entry.color)
      }
      setPose(entry.group, item, floorOf(item) + item.elevation)
      if (entry.lamp) {
        entry.lightOn = item.lightOn !== false
        entry.lamp.visible = entry.lightOn
        const point = entry.lamp.getObjectByName('lamp light') as THREE.PointLight
        point.visible = entry.lightOn && lights < MAX_LIGHTS
        point.castShadow = point.visible && lights < MAX_SHADOWS
        point.intensity = point.userData.power * this.lampLevel
        if (point.visible) lights++
      }
    }
    for (const id of [...this.entries.keys()]) if (!seen.has(id)) this.remove(id)
    this.onChange()
  }

  /** Shows the item in hand, see-through, or tinted red where it does not fit. */
  setGhost(ghost: (FurnitureGhost & { elevation: number }) | null) {
    if (!ghost) {
      this.clearGhost()
      return
    }
    if (this.ghost?.catalogId !== ghost.catalogId) {
      this.clearGhost()
      const group = new THREE.Group()
      const materials: THREE.Material[] = []
      this.ghost = { group, catalogId: ghost.catalogId, materials }
      this.ghostTinted = false
      this.root.add(group)
      group.add(placeholder(ghost.catalogId))
      const preset = getRugPreset(ghost.catalogId)
      const model = preset
        ? Promise.resolve<THREE.Object3D>(buildRug(preset, preset.size[0], preset.size[1]))
        : loadFurnitureModel(ghost.catalogId)
      void model.then((model) => {
        if (this.ghost?.group !== group || this.disposed) return
        model.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return
          o.castShadow = false
          const list = Array.isArray(o.material) ? o.material : [o.material]
          const copies = list.map((m: THREE.Material) => {
            const c = m.clone()
            c.transparent = true
            c.opacity = 0.6
            c.depthWrite = false
            materials.push(c)
            return c
          })
          o.material = Array.isArray(o.material) ? copies : copies[0]!
          o.raycast = () => {}
        })
        this.disposePlaceholders(group)
        group.clear()
        group.add(model)
        this.ghostTinted = false
        this.applyTint()
        this.onChange()
      })
    }
    setPose(this.ghost!.group, ghost, ghost.elevation)
    this.ghostBlocked = ghost.blocked
    this.applyTint()
    this.onChange()
  }

  /** Hides wall items whose wall is cut down. `wallShown` tells whether a wall stands. */
  applyDisplay(wallShown: (wallId: Id) => boolean, wallOf: (id: Id) => Id | null) {
    for (const [id, entry] of this.entries) {
      const wallId = wallOf(id)
      entry.group.visible = wallId === null || wallShown(wallId)
    }
  }

  /** The item group for an id (for highlighting). */
  groupOf(id: Id): THREE.Group | undefined {
    return this.entries.get(id)?.group
  }

  dispose() {
    this.disposed = true
    this.clearGhost()
    for (const id of [...this.entries.keys()]) this.remove(id)
  }

  private fill(entry: Entry) {
    const { group, catalogId, lamp } = entry
    group.add(placeholder(catalogId))
    if (lamp) group.add(lamp)
    this.loading++
    loadFurnitureModel(catalogId)
      .finally(() => this.loading--)
      .then((model) => {
        if (this.disposed || group.parent !== this.root || group.userData.catalogId !== catalogId)
          return
        this.disposePlaceholders(group)
        group.clear()
        group.add(model)
        entry.model = model
        if (entry.color) applyColor(catalogId, model, entry.color)
        if (lamp) {
          // The bulb sits inside the fixture: its shade would shadow the whole room.
          model.traverse((o) => (o.castShadow = false))
          group.add(lamp)
        }
        this.onChange()
      })
      .catch((error: unknown) => console.warn(`Could not load the model of ${catalogId}`, error))
  }

  private applyTint() {
    const blocked = this.ghostBlocked
    if (!this.ghost || blocked === this.ghostTinted) return
    this.ghostTinted = blocked
    for (const m of this.ghost.materials) {
      if (m instanceof THREE.MeshStandardMaterial) {
        m.emissive.set(blocked ? '#d1453b' : '#000000')
        m.emissiveIntensity = blocked ? 0.8 : 0
      }
    }
  }

  private clearGhost() {
    if (!this.ghost) return
    this.disposePlaceholders(this.ghost.group)
    disposeRug(this.ghost.group)
    this.ghost.group.removeFromParent()
    for (const m of this.ghost.materials) m.dispose()
    this.ghost = null
    this.onChange()
  }

  private disposePlaceholders(group: THREE.Object3D) {
    group.traverse((o) => {
      if (o.userData.placeholder) (o as THREE.Mesh).geometry.dispose()
    })
  }

  private remove(id: Id) {
    const entry = this.entries.get(id)
    if (!entry) return
    this.disposePlaceholders(entry.group)
    disposeRug(entry.group)
    entry.group.removeFromParent()
    this.entries.delete(id)
  }
}
