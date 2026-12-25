/**
 * The 3D scene: renderer, camera and controls, lights, ground, and the house model.
 * Renders only when something changed.
 */
import * as THREE from 'three'
import CameraControls from 'camera-controls'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { Vec2 } from '@/core/model/types'
import {
  FLOOR_LIFT,
  isInactive,
  type HouseModel,
  type PickTag,
  type SurfaceTag,
} from '../build/buildHouse'
import { FurnitureLayer } from '../furniture/FurnitureLayer'

CameraControls.install({ THREE })

const SKY = '#dde6ee'
const GROUND = '#c5d1b5'
const HIGHLIGHT = '#2f6fde'

export class ViewerEngine {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 2000)
  readonly controls: CameraControls
  private readonly sun = new THREE.DirectionalLight('#fff6e8', 2.2)
  private readonly clock = new THREE.Clock()
  private readonly highlightMaterial = new THREE.LineBasicMaterial({ color: HIGHLIGHT })
  private readonly highlightFill = new THREE.MeshBasicMaterial({
    color: HIGHLIGHT,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  private readonly highlights: THREE.Object3D[] = []
  private highlighted: PickTag[] = []
  /** Furniture, kept apart from the house model so it can change without a rebuild. */
  readonly furniture = new FurnitureLayer(() => this.invalidate())
  private readonly resizeObserver: ResizeObserver
  private model: HouseModel | null = null
  private frame = 0
  private needsRender = true

  /** Called when the camera moves (for cutaway). */
  onCameraChange: (() => void) | null = null

  constructor(private readonly host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.0
    host.appendChild(this.renderer.domElement)

    this.scene.background = new THREE.Color(SKY)
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()

    this.scene.add(new THREE.HemisphereLight('#ffffff', '#9c9484', 0.8))
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.02
    this.scene.add(this.sun, this.sun.target)

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(400, 64),
      new THREE.MeshStandardMaterial({ color: GROUND, roughness: 1 }),
    )
    // The far ground, under the lawn the house model brings.
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.05
    ground.receiveShadow = true
    this.scene.add(ground)
    this.scene.add(this.furniture.root)

    this.controls = new CameraControls(this.camera, this.renderer.domElement)
    this.controls.dollyToCursor = true
    this.controls.minDistance = 1
    this.controls.maxDistance = 300
    this.controls.maxPolarAngle = Math.PI / 2 - 0.04
    this.controls.smoothTime = 0.15
    this.controls.setLookAt(12, 12, 14, 0, 0, 0, false)

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(host)
    this.resize()
    this.loop()
  }

  /** Shows a new model. `frame` moves the camera to show the whole house. */
  setModel(model: HouseModel, frame: boolean) {
    this.clearHighlights()
    if (this.model) {
      this.scene.remove(this.model.root)
      this.model.dispose()
    }
    this.model = model
    this.scene.add(model.root)
    this.fitSun(model.bounds)
    if (frame) this.viewFrom('corner', false)
    this.invalidate()
  }

  get currentModel() {
    return this.model
  }

  /** Camera position in plan coordinates (cm). */
  get cameraPlan(): Vec2 {
    return { x: this.camera.position.x * 100, y: this.camera.position.z * 100 }
  }

  invalidate() {
    this.needsRender = true
  }

  /** Frames the house: from a corner (3/4 view) or from straight above. */
  viewFrom(view: 'corner' | 'top', animate = true) {
    const box = this.model?.bounds
    if (!box || box.isEmpty()) return
    const sphere = box.getBoundingSphere(new THREE.Sphere())
    const c = sphere.center
    // Fit the whole house (height included) in the narrower of the two view angles.
    const radius = Math.max(sphere.radius, 3)
    const vFov = THREE.MathUtils.degToRad(this.camera.fov)
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * this.camera.aspect)
    const distance = (radius / Math.sin(Math.min(vFov, hFov) / 2)) * 1.05
    if (view === 'top') {
      void this.controls.setLookAt(c.x, c.y + distance, c.z + 0.001, c.x, c.y, c.z, animate)
    } else {
      const dir = new THREE.Vector3(0.62, 0.75, 0.78).normalize().multiplyScalar(distance)
      void this.controls.setLookAt(c.x + dir.x, c.y + dir.y, c.z + dir.z, c.x, c.y, c.z, animate)
    }
  }

  /** A ray from the camera through a screen point. */
  private rayAt(clientX: number, clientY: number): THREE.Raycaster {
    const rect = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    )
    const ray = new THREE.Raycaster()
    ray.setFromCamera(ndc, this.camera)
    return ray
  }

  /**
   * The plan object under a screen point, if any: a piece of furniture, wall, opening, room,
   * stair or outdoor area. Only things that `accept` (those of the active level) can be picked;
   * the rest of the house is looked through.
   */
  pick(clientX: number, clientY: number, accept: (tag: PickTag) => boolean = () => true) {
    const roots = this.model ? [this.model.root, this.furniture.root] : [this.furniture.root]
    for (const hit of this.rayAt(clientX, clientY).intersectObjects(roots, true)) {
      if (!isVisible(hit.object) || hit.object.userData.highlight) continue
      if (isInactive(hit.object)) continue
      for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) {
        const pick = o.userData.pick as PickTag | undefined
        if (pick) {
          if (accept(pick)) return pick
          break
        }
      }
    }
    return null
  }

  /**
   * The floor point (plan cm) under a screen point, on a floor `elevation` cm above the ground,
   * or null when looking above the horizon.
   */
  floorPoint(clientX: number, clientY: number, elevation = 0): Vec2 | null {
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(elevation + FLOOR_LIFT) / 100)
    const p = this.rayAt(clientX, clientY).ray.intersectPlane(plane, new THREE.Vector3())
    if (!p || p.distanceTo(this.camera.position) > 500) return null
    return { x: p.x * 100, y: p.z * 100 }
  }

  /**
   * The surface under a screen point: the first visible thing hit, with its pick tag (if it
   * stands for a plan object), its surface kind (if it can be painted) and the material slot.
   */
  surfaceAt(
    clientX: number,
    clientY: number,
  ): { pick: PickTag | null; surface: SurfaceTag | null; slot: number } | null {
    if (!this.model) return null
    for (const hit of this.rayAt(clientX, clientY).intersectObject(this.model.root, true)) {
      if (!isVisible(hit.object) || hit.object instanceof THREE.LineSegments) continue
      if (hit.object.userData.highlight || isInactive(hit.object)) continue
      return {
        pick: (hit.object.userData.pick as PickTag | undefined) ?? null,
        surface: (hit.object.userData.surface as SurfaceTag | undefined) ?? null,
        slot: hit.face?.materialIndex ?? 0,
      }
    }
    return null
  }

  /** Outlines the given objects in the highlight color. */
  highlight(tags: PickTag[]) {
    this.clearHighlights()
    this.highlighted = tags
    // Furniture: a box around the item.
    for (const t of tags) {
      const group = t.kind === 'furniture' ? this.furniture.groupOf(t.id) : undefined
      if (!group?.visible) continue
      const box = new THREE.Box3().setFromObject(group)
      const helper = new THREE.Box3Helper(box, HIGHLIGHT)
      helper.raycast = () => {}
      helper.userData.highlight = true
      this.scene.add(helper)
      this.highlights.push(helper)
    }
    if (!this.model || tags.length === 0) {
      this.invalidate()
      return
    }
    const wanted = new Set(tags.map((t) => `${t.kind}:${t.id}`))
    this.model.root.traverse((o) => {
      const pick = o.userData.pick as PickTag | undefined
      if (!pick || !wanted.has(`${pick.kind}:${pick.id}`) || !(o instanceof THREE.Mesh)) return
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(o.geometry, 30),
        this.highlightMaterial,
      )
      edges.raycast = () => {}
      // A tint over the whole surface, so flat things like floors read as selected too.
      const fill = new THREE.Mesh(o.geometry, this.highlightFill)
      fill.raycast = () => {}
      fill.userData.sharedGeometry = true
      fill.userData.highlight = true
      o.add(edges, fill)
      this.highlights.push(edges, fill)
    })
    this.invalidate()
  }

  /** Draws the current highlight again, after highlighted things moved. */
  refreshHighlight() {
    this.highlight(this.highlighted)
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.furniture.dispose()
    this.resizeObserver.disconnect()
    this.clearHighlights()
    this.model?.dispose()
    this.controls.dispose()
    this.highlightMaterial.dispose()
    this.highlightFill.dispose()
    this.scene.environment?.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  private clearHighlights() {
    for (const h of this.highlights) {
      h.removeFromParent()
      if (!h.userData.sharedGeometry) (h as THREE.LineSegments).geometry.dispose()
    }
    this.highlights.length = 0
  }

  /** Points the sun from the south-west, high, and fits its shadow to the house. */
  private fitSun(box: THREE.Box3) {
    const c = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())
    const r = Math.max(size.x, size.z, 6) * 0.75 + 4
    this.sun.position.set(c.x - r * 0.8, r * 1.6, c.z + r * 1.1)
    this.sun.target.position.copy(c)
    const cam = this.sun.shadow.camera
    cam.left = -r
    cam.right = r
    cam.top = r
    cam.bottom = -r
    cam.near = 0.5
    cam.far = r * 5
    cam.updateProjectionMatrix()
  }

  private resize() {
    const w = this.host.clientWidth || 1
    const h = this.host.clientHeight || 1
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.invalidate()
  }

  private loop = () => {
    this.frame = requestAnimationFrame(this.loop)
    const moved = this.controls.update(this.clock.getDelta())
    if (moved) this.onCameraChange?.()
    if (moved || this.needsRender) {
      this.needsRender = false
      this.renderer.render(this.scene, this.camera)
    }
  }
}

function isVisible(o: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false
  return true
}
