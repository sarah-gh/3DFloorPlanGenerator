/**
 * A rug in 3D: a thin slab (a flat cylinder when round) with the rug's picture on top.
 * Each rug has its own texture and geometry, so `disposeRug` frees them.
 */
import * as THREE from 'three'
import { RUG_THICKNESS, type RugStyle } from '@/core/furniture/rugs'
import { rugCanvas } from '@/features/furniture/rugPicture'

/** The rug, in meters, standing on y = 0 with its back toward -z. */
export function buildRug(style: RugStyle, width: number, depth: number): THREE.Mesh {
  const texture = new THREE.CanvasTexture(rugCanvas(style, width, depth))
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  const top = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95 })
  const side = new THREE.MeshStandardMaterial({ color: style.color, roughness: 1 })
  const h = RUG_THICKNESS / 100
  let mesh: THREE.Mesh
  if (style.round) {
    const geometry = new THREE.CylinderGeometry(0.5, 0.5, h, 64)
    // Cylinder groups: 0 side, 1 top, 2 bottom.
    mesh = new THREE.Mesh(geometry, [side, top, side])
    mesh.scale.set(width / 100, 1, depth / 100)
  } else {
    const geometry = new THREE.BoxGeometry(width / 100, h, depth / 100)
    // Box groups: +x, -x, +y (top), -y, +z, -z.
    mesh = new THREE.Mesh(geometry, [side, side, top, side, side, side])
  }
  mesh.position.y = h / 2
  mesh.receiveShadow = true
  mesh.userData.rug = true
  return mesh
}

export function disposeRug(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.userData.rug) return
    o.geometry.dispose()
    for (const m of o.material as THREE.MeshStandardMaterial[]) {
      m.map?.dispose()
      m.dispose()
    }
  })
}
