/**
 * Three.js materials for surface finishes, built from the material catalog and cached so
 * surfaces with the same finish share one material and one set of textures.
 */
import * as THREE from 'three'
import { DEFAULT_FRAME_COLOR, DEFAULT_LEAF_COLOR } from '@/core/openings/styles'
import { getMaterial, type MaterialDef } from '@/core/materials/catalog'
import type { SurfaceFinish } from '@/core/model/types'
import { textureUrl, type TextureMap } from '@/features/materials/textures'

export class MaterialLibrary {
  private readonly cache = new Map<string, THREE.MeshStandardMaterial>()
  private readonly textures = new Map<string, THREE.Texture>()
  private readonly loader = new THREE.TextureLoader()
  /** Textures still loading (an export waits for them). */
  loading = 0
  /** Called when a texture finishes loading, so the view can render again. */
  onTextureLoad: () => void = () => {}
  /** Set from the renderer for sharper textures at grazing angles. */
  anisotropy = 1

  finish(finish: SurfaceFinish, options: { side?: THREE.Side } = {}): THREE.Material {
    const side = options.side ?? THREE.FrontSide
    const key = `${finish.materialId}|${finish.color}|${side}`
    let m = this.cache.get(key)
    if (!m) {
      m = this.create(getMaterial(finish.materialId), finish.color, side)
      this.cache.set(key, m)
    }
    return m
  }

  private create(def: MaterialDef, color: string, side: THREE.Side) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: def.roughness, side })
    if (!def.texture) return m
    // Colorable materials show the chosen color evenly and take only a soft relief and the
    // roughness from the texture: their color and occlusion maps have stains that look dirty
    // once recolored.
    m.normalMap = this.texture(def, 'normal')
    // arm = ambient occlusion (r), roughness (g), metalness (b); the maps multiply these.
    const arm = this.texture(def, 'arm')
    if (def.colorable) {
      m.normalScale.set(0.5, 0.5)
    } else {
      m.map = this.texture(def, 'color')
      m.aoMap = arm
    }
    m.roughnessMap = arm
    m.metalnessMap = arm
    m.roughness = 1
    m.metalness = 1
    return m
  }

  private texture(def: MaterialDef, map: TextureMap): THREE.Texture {
    const url = textureUrl(def, map)!
    let t = this.textures.get(url)
    if (!t) {
      this.loading++
      const done = () => this.loading--
      t = this.loader.load(
        url,
        () => {
          done()
          this.onTextureLoad()
        },
        undefined,
        done,
      )
      t.wrapS = THREE.RepeatWrapping
      t.wrapT = THREE.RepeatWrapping
      // UVs are in meters: one repeat per tile of the texture's real size.
      const repeat = 100 / def.texture!.size
      t.repeat.set(repeat, repeat)
      t.anisotropy = this.anisotropy
      if (map === 'color') t.colorSpace = THREE.SRGBColorSpace
      this.textures.set(url, t)
    }
    return t
  }

  /** Fixed materials for trim, frames and glass. */
  readonly wallTop = new THREE.MeshStandardMaterial({ color: '#4a4f57', roughness: 0.9 })
  readonly reveal = new THREE.MeshStandardMaterial({ color: '#ece9e3', roughness: 0.9 })
  readonly frame = new THREE.MeshStandardMaterial({ color: DEFAULT_FRAME_COLOR, roughness: 0.5 })
  readonly doorLeaf = new THREE.MeshStandardMaterial({ color: DEFAULT_LEAF_COLOR, roughness: 0.55 })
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

  private readonly tints = new Map<string, THREE.MeshStandardMaterial>()

  /** The frame or door leaf material in another color (a black frame, a green door). */
  tinted(base: 'frame' | 'doorLeaf', color: string | undefined): THREE.MeshStandardMaterial {
    if (!color) return this[base]
    const key = `${base}|${color}`
    let m = this.tints.get(key)
    if (!m) {
      m = this[base].clone()
      m.color.set(color)
      this.tints.set(key, m)
    }
    return m
  }

  dispose() {
    for (const m of this.tints.values()) m.dispose()
    this.tints.clear()
    for (const m of this.cache.values()) m.dispose()
    this.cache.clear()
    for (const t of this.textures.values()) t.dispose()
    this.textures.clear()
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
