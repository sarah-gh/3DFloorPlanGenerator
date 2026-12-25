/**
 * Furniture in the 3D view, kept apart from the house model so moving a chair does not
 * rebuild the walls. Items are matched by id: moving one only changes its transform.
 *
 * World units are meters; plan positions are cm. Plan rotation turns clockwise on screen,
 * which is a negative turn around the world's up axis.
 */
import * as THREE from 'three'
import { footprintSize } from '@/core/furniture/catalog'
import type { FurnitureItem, Id } from '@/core/model/types'
import type { FurnitureGhost } from '@/stores/furniture'
import { FLOOR_LIFT, type PickTag } from '../build/buildHouse'
import { loadFurnitureModel } from './modelCache'

interface Entry {
  group: THREE.Group
  catalogId: string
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

  /** Called when something changed that needs a new frame. */
  constructor(private readonly onChange: () => void) {
    this.root.name = 'furniture'
  }

  /**
   * Makes the scene show exactly these items. `floorOf` gives the elevation of the floor each
   * item stands on (its level's), in cm.
   */
  sync(items: readonly FurnitureItem[], floorOf: (item: FurnitureItem) => number = () => 0) {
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
        entry = { group, catalogId: item.catalogId }
        this.entries.set(item.id, entry)
        this.fill(group, item.catalogId)
      }
      setPose(entry.group, item, floorOf(item) + item.elevation)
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
      void loadFurnitureModel(ghost.catalogId).then((model) => {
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

  private fill(group: THREE.Group, catalogId: string) {
    group.add(placeholder(catalogId))
    loadFurnitureModel(catalogId)
      .then((model) => {
        if (this.disposed || group.parent !== this.root || group.userData.catalogId !== catalogId)
          return
        this.disposePlaceholders(group)
        group.clear()
        group.add(model)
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
    entry.group.removeFromParent()
    this.entries.delete(id)
  }
}
