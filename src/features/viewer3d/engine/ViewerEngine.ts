/**
 * The 3D scene: renderer, camera and controls, lights, ground, and the house model.
 * Renders only when something changed.
 */
import * as THREE from 'three'
import CameraControls from 'camera-controls'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { Vec2 } from '@/core/model/types'
import { daylight, type Daylight } from '@/core/lighting/daylight'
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

/** Walk mode: eye height above the floor (m), walking and running speeds (m/s). */
const EYE = 1.6
const WALK_SPEED = 1.4
const RUN_SPEED = 3.2
const TURN_SPEED = 1.6
/** How close (m) walking gets to a wall. */
const WALL_GAP = 0.3
/** In walk mode the orbit target sits this close in front of the eye, so orbiting turns the head. */
const LOOK_AHEAD = 0.01
/** A wider lens indoors, and the orbit one. */
const WALK_FOV = 65
const ORBIT_FOV = 40

export class ViewerEngine {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(ORBIT_FOV, 1, 0.1, 2000)
  readonly controls: CameraControls
  private readonly sun = new THREE.DirectionalLight('#fff6e8', 2.2)
  private readonly hemi = new THREE.HemisphereLight('#ffffff', '#9c9484', 0.8)
  /** Fill light for walk mode, where the ceilings keep the sun out. */
  private readonly indoor = new THREE.AmbientLight('#fff7ee', 0)
  /** The light of the time of day, and the house's box the sun is fitted to. */
  private light: Daylight = daylight(13)
  private sunBox = new THREE.Box3(new THREE.Vector3(-3, 0, -3), new THREE.Vector3(3, 3, 3))
  /** Environment maps by brightness, made when first needed (see `environmentAt`). */
  private readonly environments = new Map<number, THREE.Texture>()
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
  /** Walk mode state: the keys held down and the floor height (m). Null when orbiting. */
  private walk: { keys: Set<string>; floor: number } | null = null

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
    this.scene.environment = this.environmentAt(1)

    this.scene.add(this.hemi)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.02
    this.scene.add(this.sun, this.sun.target, this.indoor)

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

  get walking(): boolean {
    return this.walk !== null
  }

  /**
   * Walks into the house: the camera stands at `at` (plan cm) at eye height on a floor
   * `floor` cm above the ground, facing `facing` (a plan direction) or the way it looked
   * before. Dragging turns the head, keys move (see `walkKey`), the wheel zooms.
   */
  startWalk(at: Vec2, floor: number, facing?: Vec2) {
    const dir = facing
      ? new THREE.Vector3(facing.x, 0, facing.y)
      : this.camera.getWorldDirection(new THREE.Vector3()).setY(0)
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1)
    dir.normalize()
    this.walk = { keys: new Set(), floor: floor / 100 }
    const c = this.controls
    c.minDistance = c.maxDistance = LOOK_AHEAD
    c.minPolarAngle = 0.15
    c.maxPolarAngle = Math.PI - 0.15
    c.azimuthRotateSpeed = -0.35
    c.polarRotateSpeed = -0.35
    c.dollyToCursor = false
    c.mouseButtons.right = CameraControls.ACTION.NONE
    c.mouseButtons.middle = CameraControls.ACTION.NONE
    c.mouseButtons.wheel = CameraControls.ACTION.ZOOM
    c.minZoom = 0.7
    c.maxZoom = 3
    this.camera.near = 0.05
    this.camera.fov = WALK_FOV
    this.camera.updateProjectionMatrix()
    this.walkLight()
    const eye = new THREE.Vector3(at.x / 100, floor / 100 + EYE, at.y / 100)
    const look = eye.clone().addScaledVector(dir, LOOK_AHEAD)
    void c.setLookAt(eye.x, eye.y, eye.z, look.x, look.y, look.z, false)
    this.invalidate()
  }

  /** Leaves walk mode and frames the house again. */
  stopWalk() {
    if (!this.walk) return
    this.walk = null
    const c = this.controls
    c.minDistance = 1
    c.maxDistance = 300
    c.minPolarAngle = 0
    c.maxPolarAngle = Math.PI / 2 - 0.04
    c.azimuthRotateSpeed = 1
    c.polarRotateSpeed = 1
    c.dollyToCursor = true
    c.mouseButtons.right = CameraControls.ACTION.TRUCK
    c.mouseButtons.middle = CameraControls.ACTION.DOLLY
    c.mouseButtons.wheel = CameraControls.ACTION.DOLLY
    void c.zoomTo(1, false)
    this.camera.near = 0.1
    this.camera.fov = ORBIT_FOV
    this.camera.updateProjectionMatrix()
    this.indoor.intensity = 0
    this.viewFrom('corner')
  }

  /** Puts the walking eye on another floor (`floor` cm above the ground). */
  setWalkFloor(floor: number) {
    if (!this.walk) return
    const dy = floor / 100 - this.walk.floor
    this.walk.floor = floor / 100
    this.shiftCamera(new THREE.Vector3(0, dy, 0), false)
  }

  /** Walks to a plan point (cm), keeping the view direction. */
  walkTo(at: Vec2) {
    if (!this.walk) return
    const p = this.camera.position
    this.shiftCamera(new THREE.Vector3(at.x / 100 - p.x, 0, at.y / 100 - p.z), true)
  }

  /** A key went down or up in walk mode: W/S or ↑/↓ walk, A/D step aside, ←/→ turn, Shift runs. */
  walkKey(key: string, down: boolean) {
    if (!this.walk) return
    if (down) this.walk.keys.add(key)
    else this.walk.keys.delete(key)
  }

  private shiftCamera(by: THREE.Vector3, animate: boolean) {
    const pos = this.camera.position.clone().add(by)
    const target = this.controls.getTarget(new THREE.Vector3()).add(by)
    void this.controls.setLookAt(pos.x, pos.y, pos.z, target.x, target.y, target.z, animate)
  }

  /** Moves the walking eye for `dt` seconds of the keys held, sliding along walls. */
  private stepWalk(dt: number) {
    const walk = this.walk
    if (!walk || walk.keys.size === 0) return
    const k = walk.keys
    const has = (...names: string[]) => names.some((n) => k.has(n))
    const turn = Number(has('arrowleft')) - Number(has('arrowright'))
    if (turn) void this.controls.rotate(turn * TURN_SPEED * dt, 0, false)
    const ahead = Number(has('w', 'arrowup')) - Number(has('s', 'arrowdown'))
    const aside = Number(has('d')) - Number(has('a'))
    if (!ahead && !aside) return
    const forward = this.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize()
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0))
    const move = forward.multiplyScalar(ahead).addScaledVector(right, aside).normalize()
    move.multiplyScalar((k.has('shift') ? RUN_SPEED : WALK_SPEED) * dt)
    // Slide along a wall in the way; stop at a corner.
    for (let i = 0; i < 2 && move.lengthSq() > 0; i++) {
      const hit = this.wallAhead(move)
      if (!hit) break
      move.addScaledVector(hit, -move.dot(hit))
      if (i === 1 && this.wallAhead(move)) move.set(0, 0, 0)
    }
    if (move.lengthSq() > 0) this.shiftCamera(move, false)
  }

  /** The normal of the active level's wall within reach of a step `move`, if any. */
  private wallAhead(move: THREE.Vector3): THREE.Vector3 | null {
    const walls = this.model?.walls.map((w) => w.full).filter((m) => m.visible) ?? []
    if (walls.length === 0 || move.lengthSq() === 0) return null
    const dir = move.clone().normalize()
    const ray = new THREE.Raycaster()
    ray.far = move.length() + WALL_GAP
    // At knee and chest height, so low walls and window sills stop you too.
    for (const h of [0.5, 1.3]) {
      const from = this.camera.position.clone().setY((this.walk?.floor ?? 0) + h)
      ray.set(from, dir)
      const hit = ray.intersectObjects(walls, false)[0]
      if (hit?.face) {
        const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).setY(0)
        if (n.dot(dir) > 0) n.negate()
        return n.normalize()
      }
    }
    return null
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
   * The first piece of furniture under a screen point that `accept`s, and the plan point (cm)
   * where the ray meets it: where a vase would go on a table.
   */
  furnitureAt(
    clientX: number,
    clientY: number,
    accept: (id: string) => boolean,
  ): { id: string; point: Vec2 } | null {
    for (const hit of this.rayAt(clientX, clientY).intersectObject(this.furniture.root, true)) {
      if (!isVisible(hit.object) || hit.object.userData.highlight) continue
      for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) {
        const pick = o.userData.pick as PickTag | undefined
        if (!pick) continue
        if (accept(pick.id))
          return { id: pick.id, point: { x: hit.point.x * 100, y: hit.point.z * 100 } }
        break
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
    for (const t of this.environments.values()) t.dispose()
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

  /**
   * A picture of the view, `ratio` times the canvas size, without the selection highlight.
   * Returns a PNG data URL.
   */
  capture(ratio = 2): string {
    const shown = this.highlights.map((h) => h.visible)
    for (const h of this.highlights) h.visible = false
    const before = this.renderer.getPixelRatio()
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(this.host.clientWidth || 1, this.host.clientHeight || 1, false)
    this.renderer.render(this.scene, this.camera)
    // Read the picture before anything else draws (the buffer is not kept).
    const url = this.renderer.domElement.toDataURL('image/png')
    this.renderer.setPixelRatio(before)
    this.highlights.forEach((h, i) => (h.visible = shown[i]!))
    this.resize()
    return url
  }

  /** Sets the light of a time of day: sun (or moon), sky, ambient light and reflections. */
  setDaylight(light: Daylight) {
    this.light = light
    this.sun.color.set(light.sunColor)
    this.sun.intensity = light.sunIntensity
    this.hemi.color.set(light.ambientSky)
    this.hemi.groundColor.set(light.ambientGround)
    this.hemi.intensity = light.ambientIntensity
    ;(this.scene.background as THREE.Color).set(light.skyColor)
    this.host.style.background = light.skyColor
    this.scene.environment = this.environmentAt(light.environment)
    this.furniture.setLampLevel(0.3 + 0.7 * light.night)
    this.walkLight()
    this.fitSun(this.sunBox)
    this.invalidate()
  }

  /** The walk-mode fill light, dimmed at night so lamps show. */
  private walkLight() {
    this.indoor.intensity = this.walk ? 1.1 * (1 - 0.85 * this.light.night) : 0
  }

  /**
   * The room-like environment map, at a brightness (1 = day). Three.js 0.160 has no
   * scene-wide environment intensity, so dimmer maps are made from a dimmed copy of the room,
   * in 5% steps, and kept.
   */
  private environmentAt(level: number): THREE.Texture {
    const step = Math.max(1, Math.round(Math.min(1, level) * 20))
    let texture = this.environments.get(step)
    if (!texture) {
      const room = new RoomEnvironment()
      const k = step / 20
      // Dim what gives off light: the point light and the glowing panels (basic materials,
      // some shared between meshes, so each once).
      const dimmed = new Set<THREE.Material>()
      room.traverse((o) => {
        if (o instanceof THREE.Light) o.intensity *= k
        if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshBasicMaterial) {
          if (!dimmed.has(o.material)) o.material.color.multiplyScalar(k)
          dimmed.add(o.material)
        }
      })
      const pmrem = new THREE.PMREMGenerator(this.renderer)
      texture = pmrem.fromScene(room, 0.04).texture
      pmrem.dispose()
      room.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose()
          ;(o.material as THREE.Material).dispose()
        }
      })
      this.environments.set(step, texture)
    }
    return texture
  }

  /** Points the sun along the time of day's direction and fits its shadow to the house. */
  private fitSun(box: THREE.Box3) {
    this.sunBox = box.clone()
    const c = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())
    const r = Math.max(size.x, size.z, 6) * 0.75 + 4
    const d = this.light.direction
    this.sun.position.set(c.x + d.x * r * 2, c.y + d.y * r * 2, c.z + d.z * r * 2)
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
    const dt = Math.min(this.clock.getDelta(), 0.1)
    this.stepWalk(dt)
    const moved = this.controls.update(dt)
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
