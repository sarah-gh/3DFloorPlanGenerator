/**
 * Loads furniture models (Draco-compressed GLB) once and hands out copies.
 * Copies share geometry and materials with the loaded original, so they are cheap and must
 * not be disposed one by one.
 */
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { modelUrl } from '@/features/furniture/assets'

let loader: GLTFLoader | null = null
const models = new Map<string, Promise<THREE.Object3D>>()

function getLoader(): GLTFLoader {
  if (!loader) {
    const draco = new DRACOLoader()
    draco.setDecoderPath(`${import.meta.env.BASE_URL}assets/draco/`)
    loader = new GLTFLoader()
    loader.setDRACOLoader(draco)
  }
  return loader
}

function load(catalogId: string): Promise<THREE.Object3D> {
  let promise = models.get(catalogId)
  if (!promise) {
    promise = getLoader()
      .loadAsync(modelUrl(catalogId))
      .then((gltf) => {
        gltf.scene.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = true
            o.receiveShadow = true
          }
        })
        return gltf.scene
      })
    // Let a failed load be tried again later.
    promise.catch(() => models.delete(catalogId))
    models.set(catalogId, promise)
  }
  return promise
}

/** A copy of the catalog item's model, in meters, standing on y = 0, facing +z. */
export async function loadFurnitureModel(catalogId: string): Promise<THREE.Object3D> {
  return (await load(catalogId)).clone(true)
}
