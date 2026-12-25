<template>
	<div class="floor-plan-3d">
		<div ref="threeContainer" class="three-container"></div>

		<!-- 3D Controls -->
		<div class="viewer-controls">
			<div class="control-group">
				<button
					@click="resetCamera"
					class="control-btn"
					title="Reset camera to optimal view"
				>
					🏠 Reset View
				</button>
				<button
					@click="toggleWireframe"
					class="control-btn"
					:title="
						wireframe
							? 'Switch to solid view'
							: 'Switch to wireframe view'
					"
				>
					{{ wireframe ? "🔲 Solid" : "🔳 Wireframe" }}
				</button>
				<button
					@click="toggleLighting"
					class="control-btn"
					:title="
						lightingEnabled
							? 'Turn off lighting'
							: 'Turn on lighting'
					"
				>
					{{ lightingEnabled ? "💡 Lighting Off" : "🔆 Lighting On" }}
				</button>
			</div>

			<div class="control-group">
				<label>
					View Mode:
					<select v-model="viewMode" @change="updateViewMode">
						<option value="perspective">Perspective</option>
						<option value="orthographic">Orthographic</option>
						<option value="top">Top View</option>
						<option value="side">Side View</option>
					</select>
				</label>
			</div>

			<div class="control-group">
				<button @click="exportModel" class="control-btn">
					📤 Export
				</button>
				<button @click="addFurniture" class="control-btn">
					🛋️ Add Furniture
				</button>
				<button @click="openMaterialEditor" class="control-btn">
					🎨 Materials
				</button>
			</div>
		</div>

		<!-- Camera Control Help -->
		<div class="camera-help">
			<div class="help-item">
				<strong>🖱️ Mouse Controls:</strong>
			</div>
			<div class="help-item">• Left drag: Rotate view</div>
			<div class="help-item">• Right drag: Pan view</div>
			<div class="help-item">• Scroll: Zoom in/out</div>
		</div>

		<!-- Loading indicator -->
		<div v-if="isGenerating" class="loading-overlay">
			<div class="loading-spinner"></div>
			<p>Generating 3D model...</p>
		</div>

		<!-- Object info panel -->
		<div v-if="selectedObject" class="object-info">
			<h4>Selected: {{ selectedObject.type }}</h4>
			<div class="object-properties">
				<label>
					Height:
					<input
						type="number"
						v-model.number="selectedObject.height"
						@input="updateObjectProperty"
						min="1"
						max="500"
					/>
				</label>
				<label v-if="selectedObject.type === 'wall'">
					Thickness:
					<input
						type="number"
						v-model.number="selectedObject.thickness"
						@input="updateObjectProperty"
						min="1"
						max="50"
					/>
				</label>
				<button @click="deleteObject" class="btn-danger">
					🗑️ Delete
				</button>
			</div>
		</div>

		<!-- Furniture Library -->
		<div v-if="showFurnitureLibrary" class="furniture-library">
			<div class="library-header">
				<h3>Furniture Library</h3>
				<button @click="showFurnitureLibrary = false" class="close-btn">
					✕
				</button>
			</div>
			<div class="furniture-grid">
				<div
					v-for="furniture in furnitureItems"
					:key="furniture.id"
					@click="addFurnitureItem(furniture)"
					class="furniture-item"
				>
					<div class="furniture-icon">{{ furniture.icon }}</div>
					<span>{{ furniture.name }}</span>
				</div>
			</div>
		</div>
	</div>
</template>

<script>
import {
	ref,
	onMounted,
	onUnmounted,
	watch,
	nextTick,
	markRaw,
	shallowRef,
} from "vue";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import { Brush, Evaluator, SUBTRACTION } from "three-bvh-csg";
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from "three-mesh-bvh";
import {
	loadModelsIndex,
	doorModelsFallback,
	windowModelsFallback,
	bedModelsFallback,
	tableModelsFallback,
	chairModelsFallback,
	sofaModelsFallback,
  wardrobeModelsFallback,
} from "../modelsRegistry.js";

export default {
	name: "FloorPlan3DViewer",
	props: {
		floorPlanData: {
			type: Object,
			required: true,
		},
		materials: {
			type: Object,
			default: () => ({}),
		},
	},
	emits: ["update-materials", "object-selected", "update-plan", "open-material-editor"],
	setup(props, { emit }) {
		const threeContainer = ref(null);
		const scene = shallowRef(null);
		const camera = shallowRef(null);
		const renderer = shallowRef(null);
		const controls = shallowRef(null);
		const raycaster = shallowRef(markRaw(new THREE.Raycaster()));

		// Enable BVH acceleration features used by CSG
		try {
			THREE.Mesh.prototype.raycast = acceleratedRaycast;
			THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
			THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
		} catch (_) {
			// no-op: guard in case prototypes are already set or unavailable
		}
		const mouse = shallowRef(markRaw(new THREE.Vector2()));

		// State
		const isGenerating = ref(false);
		const wireframe = ref(false);
		const lightingEnabled = ref(true);
		const viewMode = ref("perspective");
		const selectedObject = ref(null);
		const showFurnitureLibrary = ref(false);

		// Model selection state
		// Removed global selects; selection is per-item stored in floorPlanData elements
		const selectedDoorModel = ref("Default (Box)");
		const selectedWindowModel = ref("Default (Box)");
		const selectedBedModel = ref("Default (Box)");
		const selectedTableModel = ref("Default (Box)");
		const selectedChairModel = ref("Default (Box)");
		const selectedSofaModel = ref("Default (Box)");
		const availableDoorModels = ref([]);
		const availableWindowModels = ref([]);
		const availableBedModels = ref([]);
		const availableTableModels = ref([]);
		const availableChairModels = ref([]);
		const availableWardrobeModels = ref([]);
		const availableSofaModels = ref([]);
		const gltfLoader = shallowRef(null);

		// 3D objects
		const meshes = ref([]);
		const lights = ref([]);
		// Per-window computed metrics used for accurate wall cutouts
		let windowMetrics = new Map();

		// Build bookkeeping: each generate3DModel() run gets an id; results from older runs are discarded
		let generationId = 0;
		let regenerateTimer = null;
		let animationId = null;
		let directionalLight = null;
		// GLTF loads started by the current generate* step; awaited before the step finishes
		let pendingLoads = [];
		// Caches: file -> Promise<gltf>, path -> Promise<Texture|null>
		const gltfCache = new Map();
		const textureCache = new Map();

		// Materials
		const materials3D = ref({
			wall: null,
			floor: null,
			ceiling: null,
			door: null,
			window: null,
		});
		let brickTextureBase = null;

		// Furniture library
		const furnitureItems = ref([
			{ id: 1, name: "Chair", icon: "🪑", size: { x: 40, y: 40, z: 80 } },
			{
				id: 2,
				name: "Table",
				icon: "🪑",
				size: { x: 120, y: 80, z: 75 },
			},
			{ id: 3, name: "Bed", icon: "🛏️", size: { x: 200, y: 120, z: 50 } },
			{ id: 4, name: "Sofa", icon: "🛋️", size: { x: 180, y: 80, z: 80 } },
			{ id: 5, name: "TV", icon: "📺", size: { x: 100, y: 20, z: 60 } },
			{
				id: 6,
				name: "Refrigerator",
				icon: "🚛",
				size: { x: 60, y: 60, z: 180 },
			},
		]);

		// Initialize Three.js scene
		const initThreeJS = () => {
			if (!threeContainer.value) return;

			// Scene
			scene.value = markRaw(new THREE.Scene());
			scene.value.background = new THREE.Color(0xf0f0f0);

			// Camera
			const container = threeContainer.value;
			const aspect = container.clientWidth / container.clientHeight;
			camera.value = markRaw(
				new THREE.PerspectiveCamera(75, aspect, 0.1, 2000)
			);
			camera.value.position.set(300, 400, 300);
			camera.value.lookAt(0, 0, 0);

			// Renderer
			renderer.value = markRaw(
				new THREE.WebGLRenderer({ antialias: true })
			);
			renderer.value.setSize(
				container.clientWidth,
				container.clientHeight
			);
			renderer.value.shadowMap.enabled = true;
			renderer.value.shadowMap.type = THREE.PCFSoftShadowMap;
			container.appendChild(renderer.value.domElement);

			// Controls - OrbitControls for proper 3D navigation
			setupControls();

			// Lighting
			setupLighting();

			// Materials
			setupMaterials();

			// Event listeners
			setupEventListeners();

			// Start render loop
			animate();
		};

		const setupControls = () => {
			// Create OrbitControls for smooth camera control
			controls.value = markRaw(
				new OrbitControls(camera.value, renderer.value.domElement)
			);

			// Configure controls for better UX
			controls.value.enableDamping = true; // Enable smooth movement
			controls.value.dampingFactor = 0.05; // Damping factor for smooth movement
			controls.value.screenSpacePanning = false; // Keep panning in world space
			controls.value.enableZoom = true; // Enable mouse wheel zoom
			controls.value.enableRotate = true; // Enable rotation
			controls.value.enablePan = true; // Enable panning

			// Set zoom limits
			controls.value.minDistance = 50; // Minimum zoom distance
			controls.value.maxDistance = 1500; // Maximum zoom distance

			// Set rotation limits
			controls.value.maxPolarAngle = Math.PI / 2.2; // Don't allow camera to go below ground
			controls.value.minPolarAngle = Math.PI / 8; // Don't allow too steep top-down view

			// Set target to center of the floor plan
			controls.value.target.set(100, 0, 100); // Adjust based on typical floor plan size
			controls.value.update();

			// Add click handler for object selection
			renderer.value.domElement.addEventListener(
				"click",
				handleObjectSelection
			);

			// Handle mouse move for raycasting
			renderer.value.domElement.addEventListener("mousemove", handlePointerMove);
		};

		const handlePointerMove = (event) => {
			if (!renderer.value) return;
			const rect = renderer.value.domElement.getBoundingClientRect();
			mouse.value.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
			mouse.value.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
		};

		// Helper function to center camera on floor plan
		const centerCameraOnFloorPlan = () => {
			if (!controls.value || meshes.value.length === 0) return;

			// Calculate bounding box of all objects (exclude infinite ground plane)
			const box = getModelBounds();

			if (!box.isEmpty()) {
				const center = box.getCenter(new THREE.Vector3());
				const size = box.getSize(new THREE.Vector3());

				// Set camera target to model vertical center for better framing
				controls.value.target.set(center.x, center.y, center.z);

				// Position camera at an appropriate distance
				const maxDim = Math.max(size.x, size.y, size.z);
				const distance = maxDim * 2;

				camera.value.position.set(
					center.x + distance * 0.5,
					center.y + distance * 0.5,
					center.z + distance * 0.5
				);

				controls.value.update();
			}
		};

		const setupLighting = () => {
			// three r155+ uses physically based light units, so intensities are higher than legacy values
			const hemiLight = markRaw(
				new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 1.6)
			);
			scene.value.add(hemiLight);
			lights.value.push(hemiLight);

			// Key light; its shadow camera is fitted to the model after every build (fitShadowCamera)
			directionalLight = markRaw(new THREE.DirectionalLight(0xffffff, 2.2));
			directionalLight.position.set(500, 500, 500);
			directionalLight.castShadow = true;
			directionalLight.shadow.mapSize.width = 2048;
			directionalLight.shadow.mapSize.height = 2048;
			directionalLight.shadow.bias = -0.0005;
			directionalLight.shadow.normalBias = 0.5;
			scene.value.add(directionalLight);
			scene.value.add(directionalLight.target);
			lights.value.push(directionalLight);
		};

		// Bounding box of the generated model (ground plane excluded)
		const getModelBounds = () => {
			const box = new THREE.Box3();
			meshes.value.forEach((mesh) => {
				if (mesh.userData?.type !== "ground") box.expandByObject(mesh);
			});
			return box;
		};

		// Fit the directional light's orthographic shadow camera around the model
		const fitShadowCamera = (box) => {
			if (!directionalLight || box.isEmpty()) return;
			const center = box.getCenter(new THREE.Vector3());
			const radius = Math.max(1, box.getBoundingSphere(new THREE.Sphere()).radius);
			const lightDir = new THREE.Vector3(1, 1.4, 0.8).normalize();
			directionalLight.position.copy(center).addScaledVector(lightDir, radius * 2);
			directionalLight.target.position.copy(center);
			directionalLight.target.updateMatrixWorld();
			const cam = directionalLight.shadow.camera;
			cam.left = -radius;
			cam.right = radius;
			cam.top = radius;
			cam.bottom = -radius;
			cam.near = 0.5;
			cam.far = radius * 4;
			cam.updateProjectionMatrix();
		};

		const setupMaterials = () => {
			materials3D.value.wall = markRaw(
				new THREE.MeshLambertMaterial({
					color: 0xffffff,
					side: THREE.DoubleSide,
				})
			);

			materials3D.value.floor = markRaw(
				new THREE.MeshLambertMaterial({
					color: 0xffffff,
					emissive: 0x222222,
				})
			);

			materials3D.value.ceiling = markRaw(
				new THREE.MeshLambertMaterial({
					color: 0xffffff,
				})
			);

			materials3D.value.door = markRaw(
				new THREE.MeshLambertMaterial({
					color: 0x8b4513,
				})
			);

			materials3D.value.window = markRaw(
				new THREE.MeshLambertMaterial({
					color: 0x87ceeb,
					transparent: true,
					opacity: 0.7,
				})
			);

			// Create brick texture for walls
			brickTextureBase = createBrickTexture();
			if (brickTextureBase) {
				materials3D.value.wall.map = brickTextureBase;
				materials3D.value.wall.needsUpdate = true;
			}
		};

		const createBrickTexture = () => {
			try {
				const canvas = document.createElement("canvas");
				const width = 256;
				const height = 128;
				canvas.width = width;
				canvas.height = height;
				const g = canvas.getContext("2d");
				if (!g) return null;

				// Mortar background
				g.fillStyle = "#d9d3c7";
				g.fillRect(0, 0, width, height);

				const rows = 8;
				const cols = 12;
				const rowH = height / rows;
				const colW = width / cols;
				const mortar = 3; // px
				const brickColor = "#b44";

				for (let r = 0; r < rows; r++) {
					const y = r * rowH;
					const offset = (r % 2) * (colW / 2);
					// Draw enough bricks to cover offset at edges
					for (let c = -1; c <= cols; c++) {
						const x = offset + c * colW;
						// Brick with mortar gap
						g.fillStyle = brickColor;
						g.fillRect(
							Math.floor(x + mortar),
							Math.floor(y + mortar),
							Math.ceil(colW - mortar * 2),
							Math.ceil(rowH - mortar * 2)
						);
					}
				}

				const tex = new THREE.CanvasTexture(canvas);
				tex.colorSpace = THREE.SRGBColorSpace;
				tex.wrapS = THREE.RepeatWrapping;
				tex.wrapT = THREE.RepeatWrapping;
				tex.anisotropy =
					renderer.value &&
					renderer.value.capabilities &&
					renderer.value.capabilities.getMaxAnisotropy
						? renderer.value.capabilities.getMaxAnisotropy()
						: 4;
				tex.needsUpdate = true;
				return tex;
			} catch (e) {
				console.warn("Failed to create brick texture:", e);
				return null;
			}
		};

		// Load texture from file path
		const loadTextureFromPath = async (texturePath) => {
			if (!textureCache.has(texturePath)) {
				textureCache.set(texturePath, loadTextureUncached(texturePath));
			}
			const base = await textureCache.get(texturePath);
			return base ? base.clone() : null;
		};

		const loadTextureUncached = (texturePath) => {
			return new Promise((resolve) => {
				const loader = new THREE.TextureLoader();
				loader.load(
					texturePath,
					(texture) => {
						texture.colorSpace = THREE.SRGBColorSpace;
						texture.wrapS = THREE.RepeatWrapping;
						texture.wrapT = THREE.RepeatWrapping;
						texture.anisotropy = renderer.value?.capabilities?.getMaxAnisotropy?.() || 4;
						texture.needsUpdate = true;
						resolve(texture);
					},
					undefined,
					(error) => {
						console.warn(`Failed to load texture: ${texturePath}`, error);
						resolve(null);
					}
				);
			});
		};

		// Create material with texture
		const createTexturedMaterial = async (textureName) => {
			const texturePaths = {
				texture1: '/assets/textures/walls/texture1.jpg',
				texture2: '/assets/textures/walls/texture2.png',
				texture3: '/assets/textures/walls/texture3.png',
				texture4: '/assets/textures/walls/texture4.jpg'
			};

			const texturePath = texturePaths[textureName];
			if (!texturePath) {
				// Fallback to default brick texture
				const material = materials3D.value.wall.clone();
				if (brickTextureBase) {
					material.map = brickTextureBase.clone();
				}
				return material;
			}

			const texture = await loadTextureFromPath(texturePath);
			const material = new THREE.MeshLambertMaterial({
				color: 0xffffff,
				side: THREE.DoubleSide,
			});

			if (texture) {
				material.map = texture;
			} else if (brickTextureBase) {
				material.map = brickTextureBase.clone();
			}

			material.needsUpdate = true;
			return markRaw(material);
		};

		const setupModelLoader = async () => {
			gltfLoader.value = markRaw(new GLTFLoader());

			// Load door models
			availableDoorModels.value = await loadModelsIndex(
				"/assets/models/doors/index.json",
				doorModelsFallback
			);

			// Load window models
			availableWindowModels.value = await loadModelsIndex(
				"/assets/models/windows/index.json",
				windowModelsFallback
			);

			// Load bed models - ADD THIS
			availableBedModels.value = await loadModelsIndex(
				"/assets/models/beds/index.json",
				bedModelsFallback
			);

			// Load table models
			availableTableModels.value = await loadModelsIndex(
				"/assets/models/tables/index.json",
				tableModelsFallback
			);

			// Load chair models
			availableChairModels.value = await loadModelsIndex(
				"/assets/models/chairs/index.json",
				chairModelsFallback
			);

			// Load sofa models
			availableSofaModels.value = await loadModelsIndex(
				"/assets/models/sofas/index.json",
				sofaModelsFallback
			);

			availableWardrobeModels.value = await loadModelsIndex(
				"/assets/models/wardrobes/index.json",
				wardrobeModelsFallback
			);
		};

		// Drop-in for gltfLoader.load(file, onLoad, onProgress, onError) that
		//  - caches parsed files and hands each caller its own clone (geometry/materials stay shared),
		//  - registers the work in pendingLoads so the build can await it.
		const trackedLoader = {
			load: (file, onLoad, _onProgress, onError) => {
				if (!gltfLoader.value) gltfLoader.value = markRaw(new GLTFLoader());
				if (!gltfCache.has(file)) {
					gltfCache.set(file, gltfLoader.value.loadAsync(file));
				}
				const task = gltfCache
					.get(file)
					.then((gltf) => {
						const clone = gltf.scene.clone(true);
						// Shared with the cache: never dispose these when clearing the scene
						clone.traverse((node) => {
							node.userData.sharedAsset = true;
						});
						onLoad({ ...gltf, scene: clone });
					})
					.catch((err) => {
						if (onError) onError(err);
						else console.warn("Model load failed:", file, err);
					});
				pendingLoads.push(task);
			},
		};

		const awaitPendingLoads = async () => {
			while (pendingLoads.length) {
				await Promise.all(pendingLoads.splice(0));
			}
		};

		// Add an object to the scene only if it belongs to the latest build; otherwise free it
		const addToScene = (obj, buildId) => {
			if (buildId !== generationId || !scene.value) {
				disposeObject(obj);
				return false;
			}
			scene.value.add(obj);
			meshes.value.push(obj);
			return true;
		};

		const isSharedMaterial = (material) =>
			Object.values(materials3D.value).includes(material);

		const disposeMaterial = (material) => {
			if (!material || isSharedMaterial(material)) return;
			for (const value of Object.values(material)) {
				if (value && value.isTexture && value !== brickTextureBase) value.dispose();
			}
			material.dispose();
		};

		// Recursively free GPU resources owned by an object (skips shared base materials and cached models)
		const disposeObject = (root) => {
			if (!root) return;
			root.traverse((node) => {
				if (!node.isMesh || node.userData?.sharedAsset) return;
				if (node.geometry) node.geometry.dispose();
				if (Array.isArray(node.material)) node.material.forEach(disposeMaterial);
				else disposeMaterial(node.material);
			});
		};

		const setupEventListeners = () => {
			window.addEventListener("resize", onWindowResize);
		};

		const onWindowResize = () => {
			if (!camera.value || !renderer.value || !threeContainer.value)
				return;

			const container = threeContainer.value;
			camera.value.aspect =
				container.clientWidth / container.clientHeight;
			camera.value.updateProjectionMatrix();
			renderer.value.setSize(
				container.clientWidth,
				container.clientHeight
			);

			// Update controls after resize
			if (controls.value && typeof controls.value.update === 'function') {
				controls.value.update();
			}
		};

		// Generate 3D model from 2D data. Safe to call repeatedly: a newer call supersedes older ones.
		const generate3DModel = async () => {
			if (!scene.value) return;

			const buildId = ++generationId;
			const isStale = () => buildId !== generationId || !scene.value;
			isGenerating.value = true;

			clearScene();
			pendingLoads = [];

			try {
				// Let the loading overlay paint before the heavy CSG work
				await nextTick();
				if (isStale()) return;

				addGroundPlane(buildId);
				// Windows first: their measured model heights drive the wall cutouts
				windowMetrics = new Map();
				generateWindows(buildId);
				await awaitPendingLoads();
				if (isStale()) return;

				await generateWalls(buildId);
				if (isStale()) return;

				generateDoors(buildId);
				generateFurniture(buildId);
				await awaitPendingLoads();
				if (isStale()) return;

				fitShadowCamera(getModelBounds());
				centerCameraOnFloorPlan();
			} catch (error) {
				console.error("Error generating 3D model:", error);
			} finally {
				if (buildId === generationId) isGenerating.value = false;
			}
		};

		// Coalesce bursts of plan edits into one rebuild
		const scheduleRegenerate = () => {
			clearTimeout(regenerateTimer);
			regenerateTimer = setTimeout(() => {
				regenerateTimer = null;
				generate3DModel();
			}, 150);
		};

		const clearScene = () => {
			meshes.value.forEach((mesh) => {
				scene.value.remove(mesh);
				disposeObject(mesh);
			});
			meshes.value = [];
		};

		const generateWalls = async (buildId) => {
			if (!props.floorPlanData.walls) return;

			// Helper: project a point onto the wall axis and compute distance to wall line
			const projectOnWall = (wall, point) => {
				const sx = wall.start.x;
				const sy = wall.start.y;
				const ex = wall.end.x;
				const ey = wall.end.y;
				const dx = ex - sx;
				const dy = ey - sy;
				const length = Math.sqrt(dx * dx + dy * dy) || 1;
				const dirX = dx / length;
				const dirY = dy / length;

				const vx = point.x - sx;
				const vy = point.y - sy;
				const t = vx * dirX + vy * dirY; // scalar projection along wall axis (0..length)

				// Perpendicular distance from point to the infinite wall line
				const distance =
					Math.abs(dy * point.x - dx * point.y + ex * sy - ey * sx) /
					length;
				return { t, distance, length, dirX, dirY };
			};

			// Collect door intervals (full-height gaps)
			const collectDoorIntervals = (wall) => {
				const thickness = wall.thickness || 5;
				const maxDistanceToWall = Math.max(8, thickness * 1.25);
				const intervals = [];

				(props.floorPlanData.doors || []).forEach((obj) => {
					const p1 = projectOnWall(wall, obj.start);
					const p2 = projectOnWall(wall, obj.end);
					const near =
						Math.min(p1.distance, p2.distance) <= maxDistanceToWall;
					if (!near) return;
					const startT = Math.max(0, Math.min(p1.t, p2.t));
					const endT = Math.min(p1.length, Math.max(p1.t, p2.t));
					if (endT <= 0 || startT >= p1.length) return;
					const clearance = 0.5;
					intervals.push([
						Math.max(0, startT - clearance),
						Math.min(p1.length, endT + clearance),
					]);
				});

				if (intervals.length === 0) return intervals;
				intervals.sort((a, b) => a[0] - b[0]);
				const merged = [intervals[0]];
				for (let i = 1; i < intervals.length; i++) {
					const last = merged[merged.length - 1];
					const curr = intervals[i];
					if (curr[0] <= last[1])
						last[1] = Math.max(last[1], curr[1]);
					else merged.push(curr);
				}
				return merged;
			};

			// Collect door cuts with vertical extent (for CSG): y0=0 to y1=door height
			const collectDoorCuts = (wall) => {
				const thickness = wall.thickness || 5;
				const maxDistanceToWall = Math.max(8, thickness * 1.25);
				const items = [];
				(props.floorPlanData.doors || []).forEach((obj) => {
					const p1 = projectOnWall(wall, obj.start);
					const p2 = projectOnWall(wall, obj.end);
					const near = Math.min(p1.distance, p2.distance) <= maxDistanceToWall;
					if (!near) return;
					const startT = Math.max(0, Math.min(p1.t, p2.t));
					const endT = Math.min(p1.length, Math.max(p1.t, p2.t));
					if (endT <= 0 || startT >= p1.length) return;
					const eps = 0.5;
					const h = typeof obj.height === 'number' ? obj.height : 90;
					items.push({ start: Math.max(0, startT - eps), end: Math.min(p1.length, endT + eps), y0: 0, y1: h });
				});
				return items;
			};

			// Collect window intervals (length spans with window meta)
			const collectWindowIntervals = (wall) => {
				const thickness = wall.thickness || 8;
				const maxDistanceToWall = Math.max(8, thickness * 1.25);
				const items = [];

				(props.floorPlanData.windows || []).forEach((obj) => {
					const p1 = projectOnWall(wall, obj.start);
					const p2 = projectOnWall(wall, obj.end);
					const assignedToThisWall = !!obj.wallId && obj.wallId === wall.id;
					const near = assignedToThisWall || (Math.min(p1.distance, p2.distance) <= maxDistanceToWall);
					if (!near) return;
					const startT = Math.max(0, Math.min(p1.t, p2.t));
					const endT = Math.min(p1.length, Math.max(p1.t, p2.t));
					if (endT <= 0 || startT >= p1.length) return;
					// Prefer measured model metrics when available to keep true proportions
					const metrics = windowMetrics.get(obj.id);
					const sill = metrics && typeof metrics.sill === 'number' ? metrics.sill : (typeof obj.sill === "number" ? obj.sill : 30);
					const wHeight = metrics && typeof metrics.height === 'number' ? metrics.height : (obj.height || 80);
					// tiny clearance to avoid z-fighting but visually seamless
					const eps = 0.5;
					items.push({
						start: Math.max(0, startT - eps),
						end: Math.min(p1.length, endT + eps),
						sill,
						wHeight,
					});
				});

				// Sort by start
				items.sort((a, b) => a.start - b.start);
				return items;
			};

			// Collect window cuts with vertical extent (for CSG)
			const collectWindowCuts = (wall, wallHeight) => {
				const thickness = wall.thickness || 8;
				const maxDistanceToWall = Math.max(8, thickness * 1.25);
				const cuts = [];
				(props.floorPlanData.windows || []).forEach((obj) => {
					// If a window is explicitly tied to a wall, only accept it for that wall
					if (obj.wallId && obj.wallId !== wall.id) return;
					const p1 = projectOnWall(wall, obj.start);
					const p2 = projectOnWall(wall, obj.end);
					const assignedToThisWall = !!obj.wallId && obj.wallId === wall.id;
					const near = assignedToThisWall || (Math.min(p1.distance, p2.distance) <= maxDistanceToWall);
					if (!near) return;
					const startT = Math.max(0, Math.min(p1.t, p2.t));
					const endT = Math.min(p1.length, Math.max(p1.t, p2.t));
					if (endT <= 0 || startT >= p1.length) return;
					// Use measured window height and sill when available to match model proportions
					const metrics = windowMetrics.get(obj.id);
					const sillRaw = metrics && typeof metrics.sill === 'number' ? metrics.sill : (typeof obj.sill === 'number' ? obj.sill : 30);
					const heightRaw = metrics && typeof metrics.height === 'number' ? metrics.height : (obj.height || 80);
					const sill = Math.max(0, sillRaw);
					const wHeight = Math.max(1, heightRaw);
					// Keep a small header above every window so the top is not fully open
					const headerGap = Math.max(6, Math.min(20, Math.round(wallHeight * 0.05)));
					const y0 = Math.max(0, sill);
					const y1 = Math.min(wallHeight - headerGap, sill + wHeight);
					if (y1 > y0) cuts.push({ start: Math.max(0, startT), end: Math.min(p1.length, endT), y0, y1 });
				});
				return cuts;
			};

			// Determine if two points are close enough to be considered the same endpoint
			const pointsClose = (a, b, tol) => {
				const dx = a.x - b.x;
				const dy = a.y - b.y;
				return Math.hypot(dx, dy) <= tol;
			};

			const unit = (dx, dy) => {
				const len = Math.sqrt(dx * dx + dy * dy) || 1;
				return { x: dx / len, y: dy / len };
			};

			const wallDir = (wall) => unit(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
			const wallNormal = (wall) => {
				const d = wallDir(wall);
				return { x: -d.y, y: d.x };
			};

			// Compute lateral offsets so later-drawn walls butt to the face of earlier walls at shared endpoints
			const computeWallOffsets = () => {
				const walls = props.floorPlanData.walls || [];
				const offsets = new Map();
				walls.forEach(w => offsets.set(w.id, 0));
				const baseTol = 6;
				for (let j = 0; j < walls.length; j++) {
					const w2 = walls[j];
					for (let i = 0; i < j; i++) {
						const w1 = walls[i];
						// Skip if near-colinear (we don't want side offset for inline extensions)
						const d1 = wallDir(w1);
						const d2 = wallDir(w2);
						const colinear = Math.abs(d1.x * d2.x + d1.y * d2.y) > 0.965; // ~15deg
						if (colinear) continue;
						const tol = Math.max(baseTol, ((w1.thickness || 8) + (w2.thickness || 8)) * 0.25);
						const sharesEndpoint =
							pointsClose(w2.start, w1.start, tol) ||
							pointsClose(w2.start, w1.end, tol) ||
							pointsClose(w2.end, w1.start, tol) ||
							pointsClose(w2.end, w1.end, tol);
						if (!sharesEndpoint) continue;
						// Determine offset sign by aligning w2's near face to w1's face
						const n1 = wallNormal(w1);
						const n2 = wallNormal(w2);
						const sign = (n1.x * n2.x + n1.y * n2.y) >= 0 ? 1 : -1;
						const shift = sign * ((w1.thickness || 8) / 2);
						offsets.set(w2.id, (offsets.get(w2.id) || 0) + shift);
						break; // only first earlier connection
					}
				}
				return offsets;
			};

			const createWallBox = async (
				start,
				end,
				wall,
				angle,
				dirX,
				dirY,
				yHeight,
				yBottom,
				lateralShift,
				cuts = []
			) => {
				const segLen = end - start;
				if (segLen <= 0 || yHeight <= 0) return;
				const thickness = wall.thickness || 8;

				// Create a group to hold wall parts
				const wallGroup = markRaw(new THREE.Group());
				const centerT = start + segLen / 2;
				const centerX = wall.start.x + dirX * centerT;
				const centerZ = wall.start.y + dirY * centerT;
				const centerY = yBottom + yHeight / 2;
				wallGroup.position.set(centerX, centerY, centerZ);
				wallGroup.rotation.y = angle;
				// Apply lateral shift (perpendicular to wall direction) to butt-join against connected wall face
				if (lateralShift && Math.abs(lateralShift) > 0.0001) {
					const nX = -dirY;
					const nZ = dirX;
					wallGroup.position.x += nX * lateralShift;
					wallGroup.position.z += nZ * lateralShift;
				}

				// If wall has different inner and outer textures
				if (wall.innerTexture || wall.outerTexture) {
					// When cuts are requested, build a single CSG wall with holes instead of multi-plane sides
					if (cuts && cuts.length > 0) {
						let finalGeometry;
						const baseGeom = markRaw(new THREE.BoxGeometry(segLen, yHeight, thickness));
						const baseBrush = new Brush(baseGeom, materials3D.value.wall);
						baseBrush.updateMatrixWorld(true);
						const evaluator = new Evaluator();
						let current = baseBrush;
					for (const c of cuts) {
							const cLen = Math.max(0, (c.end || 0) - (c.start || 0));
							const cH = Math.max(0, (c.y1 || 0) - (c.y0 || 0));
							if (cLen <= 0 || cH <= 0) continue;
						// Slightly extend cut depth to guarantee clean subtraction through wall thickness on both faces
						const cutGeom = markRaw(new THREE.BoxGeometry(cLen, cH, thickness + 0.5));
							const cutBrush = new Brush(cutGeom, materials3D.value.wall);
							const xLocal = -segLen / 2 + ((c.start || 0) + cLen / 2);
							const yLocal = -yHeight / 2 + ((c.y0 || 0) + cH / 2);
							cutBrush.position.set(xLocal, yLocal, 0);
							cutBrush.updateMatrixWorld(true);
							const next = evaluator.evaluate(current, cutBrush, SUBTRACTION);
							cutGeom.dispose();
							if (current !== baseBrush) current.geometry.dispose();
							current = next;
						}
						if (current !== baseBrush) baseGeom.dispose();
						finalGeometry = current.geometry;

						const mat = await createTexturedMaterial(wall.outerTexture || wall.innerTexture || 'texture1');
						if (mat.map) {
							const tileW = 40;
							const tileH = 20;
							mat.map.repeat.set(
								Math.max(1, Math.round(segLen / tileW)),
								Math.max(1, Math.round(yHeight / tileH))
							);
							mat.map.needsUpdate = true;
						}
						const mesh = markRaw(new THREE.Mesh(finalGeometry, mat));
						mesh.castShadow = true;
						mesh.receiveShadow = true;
						wallGroup.add(mesh);
					} else {
						// No cuts: keep the multi-plane textured construction
						const halfThickness = thickness / 2;
						const innerGeometry = markRaw(new THREE.PlaneGeometry(segLen, yHeight));
						const innerMaterial = await createTexturedMaterial(wall.innerTexture || 'texture1');
						if (innerMaterial.map) {
							const tileW = 40;
							const tileH = 20;
							innerMaterial.map.repeat.set(
								Math.max(1, Math.round(segLen / tileW)),
								Math.max(1, Math.round(yHeight / tileH))
							);
							innerMaterial.map.needsUpdate = true;
						}
						const innerMesh = markRaw(new THREE.Mesh(innerGeometry, innerMaterial));
						innerMesh.position.z = halfThickness;
						innerMesh.rotation.y = Math.PI;
						innerMesh.castShadow = true;
						innerMesh.receiveShadow = true;
						wallGroup.add(innerMesh);

						const outerGeometry = markRaw(new THREE.PlaneGeometry(segLen, yHeight));
						const outerMaterial = await createTexturedMaterial(wall.outerTexture || 'texture1');
						if (outerMaterial.map) {
							const tileW = 40;
							const tileH = 20;
							outerMaterial.map.repeat.set(
								Math.max(1, Math.round(segLen / tileW)),
								Math.max(1, Math.round(yHeight / tileH))
							);
							outerMaterial.map.needsUpdate = true;
						}
						const outerMesh = markRaw(new THREE.Mesh(outerGeometry, outerMaterial));
						outerMesh.position.z = -halfThickness;
						outerMesh.castShadow = true;
						outerMesh.receiveShadow = true;
						wallGroup.add(outerMesh);

						const sideMaterial = materials3D.value.wall.clone();
						const topBottomGeometry = markRaw(new THREE.PlaneGeometry(segLen, thickness));
						const topMesh = markRaw(new THREE.Mesh(topBottomGeometry, sideMaterial));
						topMesh.position.y = yHeight / 2;
						topMesh.rotation.x = -Math.PI / 2;
						wallGroup.add(topMesh);
						const bottomMesh = markRaw(new THREE.Mesh(topBottomGeometry.clone(), sideMaterial));
						bottomMesh.position.y = -yHeight / 2;
						bottomMesh.rotation.x = Math.PI / 2;
						wallGroup.add(bottomMesh);

						const leftRightGeometry = markRaw(new THREE.PlaneGeometry(thickness, yHeight));
						const leftMesh = markRaw(new THREE.Mesh(leftRightGeometry, sideMaterial));
						leftMesh.position.x = -segLen / 2;
						leftMesh.rotation.y = Math.PI / 2;
						wallGroup.add(leftMesh);
						const rightMesh = markRaw(new THREE.Mesh(leftRightGeometry.clone(), sideMaterial));
						rightMesh.position.x = segLen / 2;
						rightMesh.rotation.y = -Math.PI / 2;
						wallGroup.add(rightMesh);
					}
				} else {
					// Use single box geometry for walls without custom textures
					let finalGeometry;
					if (cuts && cuts.length > 0) {
						// Base wall brush in local space (centered in wallGroup)
						const baseGeom = markRaw(new THREE.BoxGeometry(segLen, yHeight, thickness));
						const baseBrush = new Brush(baseGeom, materials3D.value.wall);
						baseBrush.updateMatrixWorld(true);
						const evaluator = new Evaluator();
						let current = baseBrush;
						for (const c of cuts) {
							const cLen = Math.max(0, (c.end || 0) - (c.start || 0));
							const cH = Math.max(0, (c.y1 || 0) - (c.y0 || 0));
							if (cLen <= 0 || cH <= 0) continue;
							const cutGeom = markRaw(new THREE.BoxGeometry(cLen, cH, thickness + 0.2));
							const cutBrush = new Brush(cutGeom, materials3D.value.wall);
							const xLocal = -segLen / 2 + ((c.start || 0) + cLen / 2);
							const yLocal = -yHeight / 2 + ((c.y0 || 0) + cH / 2);
							cutBrush.position.set(xLocal, yLocal, 0);
							cutBrush.updateMatrixWorld(true);
							const next = evaluator.evaluate(current, cutBrush, SUBTRACTION);
							cutGeom.dispose();
							if (current !== baseBrush) current.geometry.dispose();
							current = next;
						}
						if (current !== baseBrush) baseGeom.dispose();
						finalGeometry = current.geometry;
					} else {
						finalGeometry = markRaw(new THREE.BoxGeometry(segLen, yHeight, thickness));
					}

					const mesh = markRaw(new THREE.Mesh(finalGeometry, materials3D.value.wall));

					// Apply default texture tiling
					if (brickTextureBase) {
						const tex = brickTextureBase.clone();
						tex.wrapS = THREE.RepeatWrapping;
						tex.wrapT = THREE.RepeatWrapping;
						const tileW = 40;
						const tileH = 20;
						tex.repeat.set(
							Math.max(1, Math.round(segLen / tileW)),
							Math.max(1, Math.round(yHeight / tileH))
						);
						tex.needsUpdate = true;
						const mat = materials3D.value.wall.clone();
						mat.map = tex;
						mat.color.setHex(0xffffff);
						mat.needsUpdate = true;
						mesh.material = mat;
					}

					mesh.castShadow = true;
					mesh.receiveShadow = true;
					wallGroup.add(mesh);
				}

				wallGroup.userData = { type: "wall", data: wall };
				addToScene(wallGroup, buildId);
			};

			const wallOffsets = computeWallOffsets();
			const wallPromises = props.floorPlanData.walls.map(async (wall) => {
				const start = wall.start;
				const end = wall.end;
				const height = wall.height || 120;
				const thickness = wall.thickness || 8;
				const lateralShift = wallOffsets.get(wall.id) || 0;

				const dx = end.x - start.x;
				const dy = end.y - start.y;
				const length = Math.sqrt(dx * dx + dy * dy);
				if (length <= 0.0001) return;

				const dirX = dx / length;
				const dirY = dy / length;
				// Use negative dy so that local +X maps to the wall direction (dirX, dirY)
				// This ensures parametric t along the wall (from start to end) aligns with local +X,
				// avoiding mirrored placement for vertical walls.
				const angle = Math.atan2(-dy, dx);

				// Build one primary wall and carve both doors and windows as CSG cuts
				const doorCuts = collectDoorCuts(wall);
				const windowCuts = collectWindowCuts(wall, height);
				const allCuts = [...doorCuts, ...windowCuts];
				await createWallBox(
					0,
					length,
					wall,
					angle,
					dirX,
					dirY,
					height,
					0,
					lateralShift,
					allCuts
				);
			});
			
			// Wait for all walls to be created
			await Promise.all(wallPromises);
		};

		const addGroundPlane = (buildId) => {
			// Create a single ground plane at y=0 for the entire scene
			const size = 5000;
			const geometry = markRaw(new THREE.PlaneGeometry(size, size));
			const mesh = markRaw(
				new THREE.Mesh(geometry, materials3D.value.floor)
			);
			mesh.rotation.x = -Math.PI / 2;
			mesh.position.y = 0;
			mesh.receiveShadow = true;
			mesh.userData = { type: "ground" };
			addToScene(mesh, buildId);
		};

		const generateFloors = (buildId) => {
			if (!props.floorPlanData.rooms) return;

			props.floorPlanData.rooms.forEach((room) => {
				if (!room.points || room.points.length < 3) return;

				// Create floor geometry from points
				const shape = markRaw(new THREE.Shape());
				shape.moveTo(room.points[0].x, room.points[0].y);

				for (let i = 1; i < room.points.length; i++) {
					shape.lineTo(room.points[i].x, room.points[i].y);
				}

				const geometry = markRaw(new THREE.ShapeGeometry(shape));
				const mesh = markRaw(
					new THREE.Mesh(geometry, materials3D.value.floor)
				);

				mesh.rotation.x = -Math.PI / 2; // Rotate to be horizontal
				mesh.receiveShadow = true;
				mesh.userData = { type: "floor", data: room };

				addToScene(mesh, buildId);
			});
		};

		const generateDoors = (buildId) => {
			if (!props.floorPlanData.doors) return;

			props.floorPlanData.doors.forEach((door) => {
				const start = door.start;
				const end = door.end;
				const height = door.height || 90;
				const thickness = 5;

				const length = Math.sqrt(
					Math.pow(end.x - start.x, 2) + Math.pow(end.y - start.y, 2)
				);

				const centerX = (start.x + end.x) / 2;
				const centerY = height / 2;
				const centerZ = (start.y + end.y) / 2;
				const angle = Math.atan2(-(end.y - start.y), end.x - start.x);

				const preferredName = door.modelName || "Default (Box)";
				const selected =
					availableDoorModels.value.find(
						(m) => m.name === preferredName
					) ||
					doorModelsFallback.find((m) => m.name === preferredName) ||
					doorModelsFallback[0];

				if (selected && selected.file) {
					trackedLoader.load(
						selected.file,
						(gltf) => {
							// Wrap and center model
							const holder = markRaw(new THREE.Group());
							const root = markRaw(gltf.scene);
							holder.add(root);
							holder.position.set(
								centerX,
								(selected.yOffset || 0) + height / 2,
								centerZ
							);

							// Compute size and center, then recenter geometry
							const preBox = new THREE.Box3().setFromObject(root);
							const preCenter = preBox.getCenter(
								new THREE.Vector3()
							);
							root.position.sub(preCenter);

							// Fit length approximately by scaling based on longest horizontal axis
							const box = new THREE.Box3().setFromObject(holder);
							const size = new THREE.Vector3();
							box.getSize(size);
							const longAxis = size.x >= size.z ? "x" : "z";
							const currentLen = Math.max(size.x, size.z) || 1;
							const factor = length / currentLen;
							holder.scale.setScalar(
								(selected.scale || 1) * factor
							);

							// Orient: align model's long axis with wall direction
							const yawOffset =
								longAxis === "x" ? 0 : Math.PI / 2;
							holder.rotation.y = angle + yawOffset;

							holder.traverse((node) => {
								if (node.isMesh) {
									node.castShadow = true;
									node.receiveShadow = true;
								}
							});
							holder.userData = { type: "door", data: door };
							addToScene(holder, buildId);
						},
						undefined,
						(err) => {
							console.warn(
								"Failed to load door model, using box fallback:",
								err
							);
							const geometry = markRaw(
								new THREE.BoxGeometry(length, height, thickness)
							);
							const mesh = markRaw(
								new THREE.Mesh(geometry, materials3D.value.door)
							);
							mesh.position.set(centerX, height / 2, centerZ);
							mesh.rotation.y = angle;
							mesh.castShadow = true;
							mesh.userData = { type: "door", data: door };
							addToScene(mesh, buildId);
						}
					);
				} else {
					const geometry = markRaw(
						new THREE.BoxGeometry(length, height, thickness)
					);
					const mesh = markRaw(
						new THREE.Mesh(geometry, materials3D.value.door)
					);
					mesh.position.set(centerX, height / 2, centerZ);
					mesh.rotation.y = angle;
					mesh.castShadow = true;
					mesh.userData = { type: "door", data: door };
					addToScene(mesh, buildId);
				}
			});
		};

		const generateWindows = (buildId) => {
			if (!props.floorPlanData.windows) return;

			props.floorPlanData.windows.forEach((window) => {
				const start = window.start;
				const end = window.end;
				const requestedHeight = window.height || 80;
				const thickness = 3;
				const sill = typeof window.sill === "number" ? window.sill : 30;

				const length = Math.sqrt(
					Math.pow(end.x - start.x, 2) + Math.pow(end.y - start.y, 2)
				);

				const centerX = (start.x + end.x) / 2;
				let centerY = sill + requestedHeight / 2;
				const centerZ = (start.y + end.y) / 2;
				const angle = Math.atan2(-(end.y - start.y), end.x - start.x);

				const preferredName = window.modelName || "Default (Box)";
				const selected =
					availableWindowModels.value.find(
						(m) => m.name === preferredName
					) ||
					windowModelsFallback.find(
						(m) => m.name === preferredName
					) ||
					windowModelsFallback[0];

				if (selected && selected.file) {
					trackedLoader.load(
						selected.file,
						(gltf) => {
							// Wrap and center model
							const holder = markRaw(new THREE.Group());
							const root = markRaw(gltf.scene);
							holder.add(root);
							const yBase = selected.yOffset || 0;
							holder.position.set(centerX, 0, centerZ);

							// Center geometry
							const preBox = new THREE.Box3().setFromObject(root);
							const preCenter = preBox.getCenter(
								new THREE.Vector3()
							);
							root.position.sub(preCenter);

							// Preserve original proportions: uniform scale by horizontal length
							const box = new THREE.Box3().setFromObject(holder);
							const size = new THREE.Vector3();
							box.getSize(size);
							const base = selected.scale || 1;
							const longAxis = size.x >= size.z ? "x" : "z";
							const currentLen = Math.max(size.x, size.z) || 1;
							const uniformScale = (length / currentLen) * base;
							holder.scale.set(uniformScale, uniformScale, uniformScale);

							// Compute scaled height and vertical placement from sill
							const scaledHeight = (size.y || 1) * uniformScale;
							centerY = yBase + sill + scaledHeight / 2;
							holder.position.y = centerY;
							// Record metrics used later for wall cutouts
							windowMetrics.set(window.id, { height: scaledHeight, length, sill });

							const yawOffset =
								longAxis === "x" ? 0 : Math.PI / 2;
							holder.rotation.y = angle + yawOffset;

							holder.traverse((node) => {
								if (node.isMesh) {
									node.castShadow = true;
									node.receiveShadow = true;
								}
							});
							holder.userData = { type: "window", data: window };
							addToScene(holder, buildId);
						},
						undefined,
						(err) => {
							console.warn(
								"Failed to load window model, using box fallback:",
								err
							);
							const geometry = markRaw(
								new THREE.BoxGeometry(length, requestedHeight, thickness)
							);
							const mesh = markRaw(
								new THREE.Mesh(
									geometry,
									materials3D.value.window
								)
							);
							// Record metrics and position for fallback box
							const scaledHeight = requestedHeight;
							windowMetrics.set(window.id, { height: scaledHeight, length, sill });
							mesh.position.set(centerX, sill + scaledHeight / 2, centerZ);
							mesh.rotation.y = angle;
							mesh.userData = { type: "window", data: window };
							addToScene(mesh, buildId);
						}
					);
				} else {
					const geometry = markRaw(
						new THREE.BoxGeometry(length, requestedHeight, thickness)
					);
					const mesh = markRaw(
						new THREE.Mesh(geometry, materials3D.value.window)
					);
					const scaledHeight = requestedHeight;
					windowMetrics.set(window.id, { height: scaledHeight, length, sill });
					mesh.position.set(centerX, sill + scaledHeight / 2, centerZ);
					mesh.rotation.y = angle;
					mesh.userData = { type: "window", data: window };
					addToScene(mesh, buildId);
				}
			});
		};

		const generateFurniture = (buildId) => {
			console.log(
				"generateFurniture called with:",
				props.floorPlanData.furniture
			);
			if (!props.floorPlanData.furniture) return;

			props.floorPlanData.furniture.forEach((furniture) => {
				console.log("Processing furniture:", furniture);
				const size = furniture.size || { x: 50, y: 50, z: 50 };

				// Check if this is a bed and if it has a specific model
				if (
					(furniture.type === "Bed" || furniture.type === "Bed") &&
					furniture.modelName
				) {
					console.log("Found bed with model:", furniture.modelName);
					const preferredName =
						furniture.modelName || "Default (Box)";
					const selected =
						availableBedModels.value.find(
							(m) => m.name === preferredName
						) ||
						bedModelsFallback.find(
							(m) => m.name === preferredName
						) ||
						bedModelsFallback[0];

					if (selected && selected.file) {
						console.log(
							"Loading bed model:",
							selected.name,
							selected.file
						);
						trackedLoader.load(
							selected.file,
							(gltf) => {
								// Wrap and center model
								const holder = markRaw(new THREE.Group());
								const root = markRaw(gltf.scene);
								holder.add(root);

								holder.position.set(
									furniture.position.x + size.x / 2,
									(selected.yOffset || 0) + size.z / 2,
									furniture.position.y + size.y / 2
								);

								// Center geometry
								const preBox = new THREE.Box3().setFromObject(
									root
								);
								const preCenter = preBox.getCenter(
									new THREE.Vector3()
								);
								root.position.sub(preCenter);

								// Scale to fit furniture size
								const box = new THREE.Box3().setFromObject(
									holder
								);
								const modelSize = new THREE.Vector3();
								box.getSize(modelSize);

								const scaleX = size.x / (modelSize.x || 1);
								const scaleY = size.y / (modelSize.z || 1);
								const scaleZ = size.z / (modelSize.y || 1);
								const scale =
									Math.min(scaleX, scaleY, scaleZ) *
									(selected.scale || 1);
								holder.scale.setScalar(scale);

								holder.traverse((node) => {
									if (node.isMesh) {
										node.castShadow = true;
										node.receiveShadow = true;
									}
								});
								holder.userData = {
									type: "furniture",
									data: furniture,
								};
								addToScene(holder, buildId);
							},
							undefined,
							(err) => {
								console.warn(
									"Failed to load bed model, using box fallback:",
									err
								);
								createFurnitureBox(furniture, size, buildId);
							}
						);
						return;
					}
				}

				// Check if this is a table and if it has a specific model
				if (
					(furniture.type === "Table" ||
						furniture.type === "Table") &&
					furniture.modelName
				) {
					console.log("Found table with model:", furniture.modelName);
					const preferredName =
						furniture.modelName || "Default (Box)";
					const selected =
						availableTableModels.value.find(
							(m) => m.name === preferredName
						) ||
						tableModelsFallback.find(
							(m) => m.name === preferredName
						) ||
						tableModelsFallback[0];

					if (selected && selected.file) {
						console.log(
							"Loading table model:",
							selected.name,
							selected.file
						);
						trackedLoader.load(
							selected.file,
							(gltf) => {
								// Wrap and center model
								const holder = markRaw(new THREE.Group());
								const root = markRaw(gltf.scene);
								holder.add(root);

								holder.position.set(
									furniture.position.x + size.x / 2,
									(selected.yOffset || 0) + size.z / 2,
									furniture.position.y + size.y / 2
								);

								// Center geometry
								const preBox = new THREE.Box3().setFromObject(
									root
								);
								const preCenter = preBox.getCenter(
									new THREE.Vector3()
								);
								root.position.sub(preCenter);

								// Scale to fit furniture size
								const box = new THREE.Box3().setFromObject(
									holder
								);
								const modelSize = new THREE.Vector3();
								box.getSize(modelSize);

								const scaleX = size.x / (modelSize.x || 1);
								const scaleY = size.y / (modelSize.z || 1);
								const scaleZ = size.z / (modelSize.y || 1);
								const scale =
									Math.min(scaleX, scaleY, scaleZ) *
									(selected.scale || 1);
								holder.scale.setScalar(scale);

								holder.traverse((node) => {
									if (node.isMesh) {
										node.castShadow = true;
										node.receiveShadow = true;
									}
								});
								holder.userData = {
									type: "furniture",
									data: furniture,
								};
								addToScene(holder, buildId);
							},
							undefined,
							(err) => {
								console.warn(
									"Failed to load table model, using box fallback:",
									err
								);
								createFurnitureBox(furniture, size, buildId);
							}
						);
						return;
					}
				}

				// Check if this is a chair and if it has a specific model
				if (
					(furniture.type === "Chair" ||
						furniture.type === "Chair") &&
					furniture.modelName
				) {
					console.log("Found chair with model:", furniture.modelName);
					const preferredName =
						furniture.modelName || "Default (Box)";
					const selected =
						availableChairModels.value.find(
							(m) => m.name === preferredName
						) ||
						chairModelsFallback.find(
							(m) => m.name === preferredName
						) ||
						chairModelsFallback[0];

					if (selected && selected.file) {
						console.log(
							"Loading chair model:",
							selected.name,
							selected.file
						);
						trackedLoader.load(
							selected.file,
							(gltf) => {
								// Wrap and center model
								const holder = markRaw(new THREE.Group());
								const root = markRaw(gltf.scene);
								holder.add(root);

								holder.position.set(
									furniture.position.x + size.x / 2,
									(selected.yOffset || 0) + size.z / 2,
									furniture.position.y + size.y / 2
								);

								// Center geometry
								const preBox = new THREE.Box3().setFromObject(
									root
								);
								const preCenter = preBox.getCenter(
									new THREE.Vector3()
								);
								root.position.sub(preCenter);

								// Scale to fit furniture size
								const box = new THREE.Box3().setFromObject(
									holder
								);
								const modelSize = new THREE.Vector3();
								box.getSize(modelSize);

								const scaleX = size.x / (modelSize.x || 1);
								const scaleY = size.y / (modelSize.z || 1);
								const scaleZ = size.z / (modelSize.y || 1);
								const scale =
									Math.min(scaleX, scaleY, scaleZ) *
									(selected.scale || 1);
								holder.scale.setScalar(scale);

								holder.traverse((node) => {
									if (node.isMesh) {
										node.castShadow = true;
										node.receiveShadow = true;
									}
								});
								holder.userData = {
									type: "furniture",
									data: furniture,
								};
								addToScene(holder, buildId);
							},
							undefined,
							(err) => {
								console.warn(
									"Failed to load chair model, using box fallback:",
									err
								);
								createFurnitureBox(furniture, size, buildId);
							}
						);
						return;
					}
				}

				// Check if this is a sofa and if it has a specific model
				if (
					(furniture.type === "Sofa" || furniture.type === "Sofa") &&
					furniture.modelName
				) {
					console.log("Found sofa with model:", furniture.modelName);
					const preferredName =
						furniture.modelName || "Default (Box)";
					const selected =
						availableSofaModels.value.find(
							(m) => m.name === preferredName
						) ||
						sofaModelsFallback.find(
							(m) => m.name === preferredName
						) ||
						sofaModelsFallback[0];

					if (selected && selected.file) {
						console.log(
							"Loading sofa model:",
							selected.name,
							selected.file
						);
						trackedLoader.load(
							selected.file,
							(gltf) => {
								// Wrap and center model
								const holder = markRaw(new THREE.Group());
								const root = markRaw(gltf.scene);
								holder.add(root);

								holder.position.set(
									furniture.position.x + size.x / 2,
									(selected.yOffset || 0) + size.z / 2,
									furniture.position.y + size.y / 2
								);

								// Center geometry
								const preBox = new THREE.Box3().setFromObject(
									root
								);
								const preCenter = preBox.getCenter(
									new THREE.Vector3()
								);
								root.position.sub(preCenter);

								// Scale to fit furniture size
								const box = new THREE.Box3().setFromObject(
									holder
								);
								const modelSize = new THREE.Vector3();
								box.getSize(modelSize);

								const scaleX = size.x / (modelSize.x || 1);
								const scaleY = size.y / (modelSize.z || 1);
								const scaleZ = size.z / (modelSize.y || 1);
								const scale =
									Math.min(scaleX, scaleY, scaleZ) *
									(selected.scale || 1);
								holder.scale.setScalar(scale);

								holder.traverse((node) => {
									if (node.isMesh) {
										node.castShadow = true;
										node.receiveShadow = true;
									}
								});
								holder.userData = {
									type: "furniture",
									data: furniture,
								};
								addToScene(holder, buildId);
							},
							undefined,
							(err) => {
								console.warn(
									"Failed to load sofa model, using box fallback:",
									err
								);
								createFurnitureBox(furniture, size, buildId);
							}
						);
						return;
					}
				}

				// Check if this is a wardrobe and if it has a specific model
				if (
					(furniture.type === "Wardrobe" || furniture.type === "Wardrobe") &&
					furniture.modelName
				) {
					console.log("Found wardrobe with model:", furniture.modelName);
					const preferredName =
						furniture.modelName || "Default (Box)";
					const selected =
						availableWardrobeModels.value.find(
							(m) => m.name === preferredName
						) ||
						wardrobeModelsFallback.find(
							(m) => m.name === preferredName
						) ||
						wardrobeModelsFallback[0];

					if (selected && selected.file) {
						console.log(
							"Loading wardrobe model:",
							selected.name,
							selected.file
						);
						trackedLoader.load(
							selected.file,
							(gltf) => {
								// Wrap and center model
								const holder = markRaw(new THREE.Group());
								const root = markRaw(gltf.scene);
								holder.add(root);

								holder.position.set(
									furniture.position.x + size.x / 2,
									(selected.yOffset || 0) + size.z / 2,
									furniture.position.y + size.y / 2
								);

								// Center geometry
								const preBox = new THREE.Box3().setFromObject(
									root
								);
								const preCenter = preBox.getCenter(
									new THREE.Vector3()
								);
								root.position.sub(preCenter);

								// Scale to fit furniture size
								const box = new THREE.Box3().setFromObject(
									holder
								);
								const modelSize = new THREE.Vector3();
								box.getSize(modelSize);

								const scaleX = size.x / (modelSize.x || 1);
								const scaleY = size.y / (modelSize.z || 1);
								const scaleZ = size.z / (modelSize.y || 1);
								const scale =
									Math.min(scaleX, scaleY, scaleZ) *
									(selected.scale || 1);
								holder.scale.setScalar(scale);

								holder.traverse((node) => {
									if (node.isMesh) {
										node.castShadow = true;
										node.receiveShadow = true;
									}
								});
								holder.userData = {
									type: "furniture",
									data: furniture,
								};
								addToScene(holder, buildId);
							},
							undefined,
							(err) => {
								console.warn(
									"Failed to load wardrobe model, using box fallback:",
									err
								);
								createFurnitureBox(furniture, size, buildId);
							}
						);
						return;
					}
				}

				// Fallback to box for non-bed furniture or when no model is specified
				createFurnitureBox(furniture, size, buildId);
			});
		};

		const createFurnitureBox = (furniture, size, buildId) => {
			const geometry = markRaw(
				new THREE.BoxGeometry(size.x, size.z, size.y)
			);
			const material = markRaw(
				new THREE.MeshLambertMaterial({ color: 0x8b4513 })
			);
			const mesh = markRaw(new THREE.Mesh(geometry, material));

			mesh.position.set(
				furniture.position.x + size.x / 2,
				size.z / 2,
				furniture.position.y + size.y / 2
			);

			mesh.castShadow = true;
			mesh.receiveShadow = true;
			mesh.userData = { type: "furniture", data: furniture };

			addToScene(mesh, buildId);
		};

		// Object selection
		const handleObjectSelection = (event) => {
			raycaster.value.setFromCamera(mouse.value, camera.value);
			const intersects = raycaster.value.intersectObjects(meshes.value);

			if (intersects.length > 0) {
				// Pick first valid non-ground object with data
				const hit = intersects.find(
					(i) =>
						i.object?.userData?.type !== "ground" &&
						i.object?.userData?.data
				);
				if (hit) {
					const selectedMesh = hit.object;
					const data = selectedMesh.userData.data || {};
					selectedObject.value = {
						mesh: selectedMesh,
						type: selectedMesh.userData.type,
						data,
						height: data.height || 150,
						thickness: data.thickness || 8,
					};
					emit("object-selected", selectedObject.value);
					return;
				}
			}
			selectedObject.value = null;
		};

		// Controls
		const resetCamera = () => {
			if (meshes.value.length > 0) {
				// Use smart centering based on actual objects
				centerCameraOnFloorPlan();
			} else {
				// Fallback to default position if no objects
				if (camera.value && controls.value) {
					camera.value.position.set(300, 200, 300);
					controls.value.target.set(100, 0, 100);
					controls.value.update();
				}
			}
		};

		const toggleWireframe = () => {
			wireframe.value = !wireframe.value;
			meshes.value.forEach((mesh) => {
				if (mesh.material) {
					mesh.material.wireframe = wireframe.value;
				}
			});
		};

		const toggleLighting = () => {
			lightingEnabled.value = !lightingEnabled.value;
			lights.value.forEach((light) => {
				light.visible = lightingEnabled.value;
			});
		};

		const updateViewMode = () => {
			if (!camera.value || !controls.value) return;

			switch (viewMode.value) {
				case "top":
					camera.value.position.set(100, 600, 100);
					controls.value.target.set(100, 0, 100);
					break;
				case "side":
					camera.value.position.set(500, 150, 100);
					controls.value.target.set(100, 60, 100);
					break;
				case "orthographic":
					// Keep current position but could switch camera type here if needed
					break;
				default: // perspective
					resetCamera();
					return;
			}

			controls.value.update();
		};

		const updateObjectProperty = async () => {
			if (!selectedObject.value) return;

			// Update the mesh based on changed properties
			// This would typically regenerate the specific object
			await generate3DModel();
		};

		const deleteObject = () => {
			if (!selectedObject.value) return;

			// Remove from scene
			scene.value.remove(selectedObject.value.mesh);

			// Remove from data
			const updatedData = { ...props.floorPlanData };
			const type = selectedObject.value.type + "s"; // walls, doors, etc.
			if (updatedData[type]) {
				updatedData[type] = updatedData[type].filter(
					(item) => item.id !== selectedObject.value.data.id
				);
			}

			emit("update-plan", updatedData);
			selectedObject.value = null;
		};

		const addFurniture = () => {
			showFurnitureLibrary.value = true;
		};

		const addFurnitureItem = (furnitureType) => {
			const newFurniture = {
				id: Date.now() + Math.random(),
				type: furnitureType.name,
				position: { x: 0, y: 0 },
				size: furnitureType.size,
				icon: furnitureType.icon,
			};

			const updatedData = { ...props.floorPlanData };
			if (!updatedData.furniture) updatedData.furniture = [];
			updatedData.furniture.push(newFurniture);

			emit("update-plan", updatedData);
			showFurnitureLibrary.value = false;
		};

		const openMaterialEditor = () => {
			emit("open-material-editor");
		};

		const exportModel = () => {
			// This would implement model export functionality
			alert("Export functionality would be implemented here");
		};

		// Animation loop
		const animate = () => {
			animationId = requestAnimationFrame(animate);

			// Update controls for smooth damping
			if (controls.value) {
				controls.value.update();
			}

			if (renderer.value && scene.value && camera.value) {
				renderer.value.render(scene.value, camera.value);
			}
		};

		// Watchers
		watch(
			() => props.floorPlanData,
			() => {
				scheduleRegenerate();
			},
			{ deep: true }
		);

		watch(
			() => props.materials,
			() => {
				updateMaterials();
			},
			{ deep: true }
		);

		const updateMaterials = () => {
			if (props.materials.walls?.color) {
				materials3D.value.wall.color.setHex(
					parseInt(props.materials.walls.color.replace("#", "0x"))
				);
			}
			if (props.materials.floors?.color) {
				materials3D.value.floor.color.setHex(
					parseInt(props.materials.floors.color.replace("#", "0x"))
				);
			}
		};

		onMounted(() => {
			nextTick(async () => {
				initThreeJS();
				setupModelLoader();
				await generate3DModel();
			});
		});

		onUnmounted(() => {
			// Invalidate any in-flight build so late callbacks dispose their results instead of adding them
			generationId++;
			clearTimeout(regenerateTimer);
			if (animationId !== null) cancelAnimationFrame(animationId);
			animationId = null;
			window.removeEventListener("resize", onWindowResize);

			if (scene.value) {
				clearScene();
				Object.values(materials3D.value).forEach((m) => m && m.dispose());
				if (brickTextureBase) brickTextureBase.dispose();
			}
			textureCache.forEach((p) => p.then((t) => t && t.dispose()));
			textureCache.clear();
			gltfCache.forEach((p) =>
				p.then((gltf) => {
					gltf.scene.traverse((node) => {
						if (!node.isMesh) return;
						node.geometry?.dispose();
						const mats = Array.isArray(node.material) ? node.material : [node.material];
						mats.forEach((m) => {
							if (!m) return;
							Object.values(m).forEach((v) => v && v.isTexture && v.dispose());
							m.dispose();
						});
					});
				}).catch(() => {})
			);
			gltfCache.clear();

			if (controls.value) {
				controls.value.dispose();
			}
			if (renderer.value) {
				const canvas = renderer.value.domElement;
				canvas.removeEventListener("click", handleObjectSelection);
				canvas.removeEventListener("mousemove", handlePointerMove);
				renderer.value.dispose();
				renderer.value.forceContextLoss();
				canvas.remove();
			}
			scene.value = null;
			renderer.value = null;
		});

		return {
			threeContainer,
			isGenerating,
			wireframe,
			lightingEnabled,
			viewMode,
			selectedObject,
			showFurnitureLibrary,
			furnitureItems,
			resetCamera,
			toggleWireframe,
			toggleLighting,
			updateViewMode,
			selectedDoorModel,
			selectedWindowModel,
			availableDoorModels,
			availableWindowModels,
			availableBedModels,
			availableTableModels,
			selectedChairModel,
			availableChairModels,
      availableWardrobeModels,
			selectedSofaModel,
			availableSofaModels,
			updateObjectProperty,
			deleteObject,
			addFurniture,
			addFurnitureItem,
			openMaterialEditor,
			exportModel,
		};
	},
};
</script>

<style scoped>
.floor-plan-3d {
	display: flex;
	flex-direction: column;
	height: 100%;
	position: relative;
}

.three-container {
	flex: 1;
	width: 100%;
	height: 100%;
	background: #f0f0f0;
}

.viewer-controls {
	display: flex;
	justify-content: space-between;
	align-items: center;
	padding: 0.5rem 1rem;
	background: #f8f9fa;
	border-top: 1px solid #e9ecef;
	gap: 1rem;
	flex-wrap: wrap;
}

.control-group {
	display: flex;
	align-items: center;
	gap: 0.5rem;
}

.control-group label {
	display: flex;
	align-items: center;
	gap: 0.5rem;
	font-size: 0.875rem;
	color: #495057;
}

.control-group select {
	padding: 0.25rem 0.5rem;
	border: 1px solid #dee2e6;
	border-radius: 4px;
	font-size: 0.875rem;
}

.control-btn {
	padding: 0.5rem 1rem;
	border: 1px solid #dee2e6;
	background: white;
	border-radius: 6px;
	cursor: pointer;
	font-size: 0.875rem;
	transition: all 0.2s ease;
	white-space: nowrap;
}

.control-btn:hover {
	background: #f8f9fa;
	border-color: #adb5bd;
}

.camera-help {
	position: absolute;
	bottom: 20px;
	left: 20px;
	background: rgba(0, 0, 0, 0.7);
	color: white;
	padding: 10px;
	border-radius: 8px;
	font-size: 0.8rem;
	line-height: 1.4;
	z-index: 100;
}

.help-item {
	margin-bottom: 4px;
}

.help-item:last-child {
	margin-bottom: 0;
}

.loading-overlay {
	position: absolute;
	top: 0;
	left: 0;
	right: 0;
	bottom: 0;
	background: rgba(0, 0, 0, 0.7);
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	color: white;
	z-index: 100;
}

.loading-spinner {
	width: 40px;
	height: 40px;
	border: 4px solid rgba(255, 255, 255, 0.3);
	border-top: 4px solid white;
	border-radius: 50%;
	animation: spin 1s linear infinite;
	margin-bottom: 1rem;
}

@keyframes spin {
	0% {
		transform: rotate(0deg);
	}
	100% {
		transform: rotate(360deg);
	}
}

.object-info {
	position: absolute;
	top: 1rem;
	right: 1rem;
	background: white;
	padding: 1rem;
	border-radius: 8px;
	box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
	min-width: 200px;
	z-index: 10;
}

.object-info h4 {
	margin: 0 0 1rem 0;
	color: #333;
}

.object-properties {
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
}

.object-properties label {
	display: flex;
	justify-content: space-between;
	align-items: center;
	font-size: 0.875rem;
}

.object-properties input {
	width: 80px;
	padding: 0.25rem;
	border: 1px solid #dee2e6;
	border-radius: 4px;
}

.btn-danger {
	padding: 0.5rem 1rem;
	background: #dc3545;
	color: white;
	border: none;
	border-radius: 4px;
	cursor: pointer;
	font-size: 0.875rem;
	margin-top: 0.5rem;
}

.btn-danger:hover {
	background: #c82333;
}

.furniture-library {
	position: absolute;
	top: 50%;
	left: 50%;
	transform: translate(-50%, -50%);
	background: white;
	border-radius: 12px;
	box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
	padding: 1.5rem;
	min-width: 400px;
	max-width: 600px;
	z-index: 20;
}

.library-header {
	display: flex;
	justify-content: space-between;
	align-items: center;
	margin-bottom: 1rem;
}

.library-header h3 {
	margin: 0;
	color: #333;
}

.close-btn {
	background: none;
	border: none;
	font-size: 1.5rem;
	cursor: pointer;
	color: #6c757d;
}

.close-btn:hover {
	color: #495057;
}

.furniture-grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
	gap: 1rem;
}

.furniture-item {
	display: flex;
	flex-direction: column;
	align-items: center;
	padding: 1rem;
	border: 1px solid #e9ecef;
	border-radius: 8px;
	cursor: pointer;
	transition: all 0.2s ease;
}

.furniture-item:hover {
	background: #f8f9fa;
	border-color: #667eea;
	transform: translateY(-2px);
}

.furniture-icon {
	font-size: 2rem;
	margin-bottom: 0.5rem;
}

@media (max-width: 768px) {
	.viewer-controls {
		flex-direction: column;
		gap: 0.5rem;
	}

	.control-group {
		justify-content: center;
	}

	.object-info {
		position: relative;
		top: auto;
		right: auto;
		margin: 1rem;
	}

	.furniture-library {
		margin: 1rem;
		min-width: auto;
		width: calc(100% - 2rem);
	}

	.furniture-grid {
		grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
	}
}
</style>
