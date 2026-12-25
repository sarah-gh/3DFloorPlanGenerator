<template>
  <div class="model-preview" ref="container">
    <div class="label">{{ model?.name || 'Model' }}</div>
  </div>
</template>

<script>
import { ref, onMounted, onUnmounted, markRaw, watch } from 'vue'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader'

export default {
  name: 'ModelPreview',
  props: {
    model: { type: Object, required: true },
    width: { type: Number, default: 160 },
    height: { type: Number, default: 120 }
  },
  setup(props) {
    const container = ref(null)
    const scene = ref(null)
    const camera = ref(null)
    const renderer = ref(null)
    const rootHolder = ref(null)
    const animationId = ref(null)
    const loader = ref(null)

    const init = () => {
      if (!container.value) return

      scene.value = markRaw(new THREE.Scene())
      scene.value.background = new THREE.Color(0xf7f7f7)

      const aspect = props.width / props.height
      camera.value = markRaw(new THREE.PerspectiveCamera(45, aspect, 0.1, 1000))
      camera.value.position.set(0, 0, 3)

      const ambient = new THREE.AmbientLight(0xffffff, 0.9)
      scene.value.add(ambient)
      const dir = new THREE.DirectionalLight(0xffffff, 0.6)
      dir.position.set(3, 5, 4)
      scene.value.add(dir)

      renderer.value = markRaw(new THREE.WebGLRenderer({ antialias: true, alpha: true }))
      renderer.value.setSize(props.width, props.height)
      renderer.value.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      container.value.appendChild(renderer.value.domElement)

      rootHolder.value = markRaw(new THREE.Group())
      scene.value.add(rootHolder.value)

      loader.value = markRaw(new GLTFLoader())
      loadModel()

      animate()
    }

    const loadModel = () => {
      // Clear previous
      while (rootHolder.value.children.length) {
        rootHolder.value.remove(rootHolder.value.children[0])
      }

      if (!props.model || !props.model.file) {
        const geo = new THREE.BoxGeometry(1, 2, 0.2)
        const mat = new THREE.MeshStandardMaterial({ color: 0x999999 })
        const mesh = new THREE.Mesh(geo, mat)
        rootHolder.value.add(mesh)
        fitCamera()
        return
      }

      loader.value.load(props.model.file, (gltf) => {
        const holder = new THREE.Group()
        const root = gltf.scene
        holder.add(root)

        // Center model
        const preBox = new THREE.Box3().setFromObject(root)
        const preCenter = preBox.getCenter(new THREE.Vector3())
        root.position.sub(preCenter)

        // Scale to fit in unit cube then we'll position camera
        const box = new THREE.Box3().setFromObject(holder)
        const size = new THREE.Vector3()
        box.getSize(size)
        const maxDim = Math.max(size.x, size.y, size.z) || 1
        const target = 1.5
        const scale = target / maxDim
        holder.scale.setScalar((props.model.scale || 1) * scale)

        rootHolder.value.add(holder)
        fitCamera()
      }, undefined, () => {
        // Fallback to box on error
        const geo = new THREE.BoxGeometry(1, 2, 0.2)
        const mat = new THREE.MeshStandardMaterial({ color: 0x999999 })
        const mesh = new THREE.Mesh(geo, mat)
        rootHolder.value.add(mesh)
        fitCamera()
      })
    }

    const fitCamera = () => {
      const bbox = new THREE.Box3().setFromObject(rootHolder.value)
      const size = new THREE.Vector3()
      const center = new THREE.Vector3()
      bbox.getSize(size)
      bbox.getCenter(center)

      const maxDim = Math.max(size.x, size.y, size.z) || 1
      const fov = camera.value.fov * (Math.PI / 180)
      const fitHeightDistance = maxDim / (2 * Math.tan(fov / 2))
      const fitWidthDistance = fitHeightDistance / camera.value.aspect
      const distance = 1.2 * Math.max(fitHeightDistance, fitWidthDistance)

      camera.value.position.set(0, 0.1 * maxDim, distance)
      camera.value.lookAt(0, 0, 0)
    }

    const animate = () => {
      animationId.value = requestAnimationFrame(animate)
      if (rootHolder.value) {
        rootHolder.value.rotation.y += 0.01
      }
      if (renderer.value && scene.value && camera.value) {
        renderer.value.render(scene.value, camera.value)
      }
    }

    const dispose = () => {
      if (animationId.value) cancelAnimationFrame(animationId.value)
      if (renderer.value) {
        renderer.value.dispose()
        if (renderer.value.domElement && renderer.value.domElement.parentNode) {
          renderer.value.domElement.parentNode.removeChild(renderer.value.domElement)
        }
      }
      if (scene.value) {
        scene.value.traverse(obj => {
          if (obj.isMesh) {
            if (obj.geometry) obj.geometry.dispose()
            if (obj.material) {
              if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose())
              else obj.material.dispose()
            }
          }
        })
      }
    }

    onMounted(() => {
      init()
    })

    onUnmounted(() => {
      dispose()
    })

    watch(() => props.model, () => {
      if (scene.value) loadModel()
    })

    return { container }
  }
}
</script>

<style scoped>
.model-preview {
  width: 100%;
  height: 100%;
  position: relative;
  background: #f7f7f7;
  border-radius: 8px;
  overflow: hidden;
}
.label {
  position: absolute;
  left: 8px;
  bottom: 6px;
  background: rgba(255, 255, 255, 0.85);
  color: #333;
  font-size: 12px;
  padding: 2px 6px;
  border-radius: 4px;
}
</style>


