/**
 * Changing a model's color: its main material (the one covering the most surface, such as a
 * sofa's fabric) gets the new color. A textured material keeps its texture in grey, brought
 * up to a light average, so the weave or grain still shows under the color.
 *
 * Model copies share materials (see modelCache.ts), so the tinted materials are shared too:
 * one per material and color.
 */
import * as THREE from 'three'

const triangle = new THREE.Triangle()
const a = new THREE.Vector3()
const b = new THREE.Vector3()
const c = new THREE.Vector3()

function area(geometry: THREE.BufferGeometry, start: number, count: number): number {
  const pos = geometry.getAttribute('position')
  if (!pos) return 0
  const index = geometry.getIndex()
  let total = 0
  const end = Math.min(start + count, index ? index.count : pos.count)
  for (let i = start; i + 2 < end; i += 3) {
    const [i0, i1, i2] = index
      ? [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
      : [i, i + 1, i + 2]
    a.fromBufferAttribute(pos, i0)
    b.fromBufferAttribute(pos, i1)
    c.fromBufferAttribute(pos, i2)
    total += triangle.set(a, b, c).getArea()
  }
  return total
}

/** Uuid of the material that covers the most surface of the model. */
const mainOf = new Map<string, string>()

export function mainMaterial(catalogId: string, model: THREE.Object3D): string | null {
  const known = mainOf.get(catalogId)
  if (known) return known
  const areas = new Map<string, number>()
  model.updateMatrixWorld(true)
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const scale = o.matrixWorld.getMaxScaleOnAxis() ** 2
    const materials: THREE.Material[] = Array.isArray(o.material) ? o.material : [o.material]
    const geometry = o.geometry as THREE.BufferGeometry
    const groups = geometry.groups.length
      ? geometry.groups
      : [{ start: 0, count: Infinity, materialIndex: 0 }]
    for (const g of groups) {
      const m = materials[g.materialIndex ?? 0]
      if (!m) continue
      areas.set(m.uuid, (areas.get(m.uuid) ?? 0) + area(geometry, g.start, g.count) * scale)
    }
  })
  let best: string | null = null
  for (const [uuid, value] of areas) if (!best || value > areas.get(best)!) best = uuid
  if (best) mainOf.set(catalogId, best)
  return best
}

/** A texture's picture in grey, brightened so its average is light. */
const greys = new Map<string, THREE.Texture>()

function greyTexture(map: THREE.Texture): THREE.Texture | null {
  const known = greys.get(map.uuid)
  if (known) return known
  const image = map.image as CanvasImageSource & { width: number; height: number }
  if (!image?.width) return null
  const scale = Math.min(1, 512 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const px = data.data
  let sum = 0
  for (let i = 0; i < px.length; i += 4)
    sum += 0.2126 * px[i]! + 0.7152 * px[i + 1]! + 0.0722 * px[i + 2]!
  const mean = sum / (px.length / 4) || 1
  // Bring the average up to about 85 % white, without blowing out the light parts.
  const gain = Math.min(4, (0.85 * 255) / mean)
  for (let i = 0; i < px.length; i += 4) {
    const l = Math.min(255, (0.2126 * px[i]! + 0.7152 * px[i + 1]! + 0.0722 * px[i + 2]!) * gain)
    px[i] = px[i + 1] = px[i + 2] = l
  }
  ctx.putImageData(data, 0, 0)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.flipY = map.flipY
  texture.wrapS = map.wrapS
  texture.wrapT = map.wrapT
  texture.repeat.copy(map.repeat)
  texture.offset.copy(map.offset)
  texture.rotation = map.rotation
  texture.channel = map.channel
  texture.anisotropy = map.anisotropy
  greys.set(map.uuid, texture)
  return texture
}

const tinted = new Map<string, THREE.Material>()

function tint(material: THREE.Material, color: string): THREE.Material {
  const key = `${material.uuid}|${color}`
  let m = tinted.get(key)
  if (!m) {
    const copy = material.clone() as THREE.MeshStandardMaterial
    if (copy.color) copy.color.set(color)
    if (copy.map) copy.map = greyTexture(copy.map) ?? copy.map
    m = copy
    tinted.set(key, m)
  }
  return m
}

/**
 * Gives a model copy the color (`null`: back to its own). The main material is found once
 * per catalog item, on the first copy.
 */
export function applyColor(catalogId: string, model: THREE.Object3D, color: string | null) {
  const main = mainMaterial(catalogId, model)
  if (!main) return
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const own: THREE.Material | THREE.Material[] = o.userData.ownMaterial ?? o.material
    o.userData.ownMaterial = own
    const swap = (m: THREE.Material) => (color && m.uuid === main ? tint(m, color) : m)
    o.material = Array.isArray(own) ? own.map(swap) : swap(own)
  })
}
