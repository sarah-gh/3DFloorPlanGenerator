/**
 * Materials for the house, cached by finish so walls with the same color share one material.
 * Phase 3 replaces the flat colors with textures from the material catalog.
 */
import * as THREE from 'three'
import type { SurfaceFinish } from '@/core/model/types'

const ROUGHNESS: Record<string, number> = {
  paint: 0.9,
  plaster: 0.95,
  'wood-oak': 0.6,
  'roof-tiles': 0.8,
}

export class MaterialLibrary {
  private readonly cache = new Map<string, THREE.Material>()

  finish(finish: SurfaceFinish, options: { side?: THREE.Side } = {}): THREE.Material {
    const key = `${finish.materialId}|${finish.color}|${options.side ?? THREE.FrontSide}`
    let m = this.cache.get(key)
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        color: finish.color,
        roughness: ROUGHNESS[finish.materialId] ?? 0.85,
        side: options.side ?? THREE.FrontSide,
      })
      this.cache.set(key, m)
    }
    return m
  }

  /** Fixed materials for trim, frames and glass. */
  readonly wallTop = new THREE.MeshStandardMaterial({ color: '#4a4f57', roughness: 0.9 })
  readonly reveal = new THREE.MeshStandardMaterial({ color: '#ece9e3', roughness: 0.9 })
  readonly frame = new THREE.MeshStandardMaterial({ color: '#f4f2ee', roughness: 0.5 })
  readonly doorLeaf = new THREE.MeshStandardMaterial({ color: '#9c7350', roughness: 0.55 })
  readonly metal = new THREE.MeshStandardMaterial({
    color: '#b9bcc0',
    roughness: 0.3,
    metalness: 0.9,
  })
  readonly glass = new THREE.MeshPhysicalMaterial({
    color: '#cfe4f2',
    roughness: 0.05,
    transmission: 0.9,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  })

  dispose() {
    for (const m of this.cache.values()) m.dispose()
    this.cache.clear()
    for (const m of [
      this.wallTop,
      this.reveal,
      this.frame,
      this.doorLeaf,
      this.metal,
      this.glass,
    ]) {
      m.dispose()
    }
  }
}
