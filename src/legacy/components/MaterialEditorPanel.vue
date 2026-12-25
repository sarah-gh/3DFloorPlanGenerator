<template>
  <div class="material-editor-overlay" @click="$emit('close')">
    <div class="material-editor-panel" @click.stop>
      <div class="panel-header">
        <h3>🎨 Material Editor</h3>
        <button @click="$emit('close')" class="close-btn">✕</button>
      </div>

      <div class="panel-content">
        <!-- Material Categories -->
        <div class="material-categories">
          <button 
            v-for="category in materialCategories"
            :key="category.key"
            @click="selectedCategory = category.key"
            :class="{ active: selectedCategory === category.key }"
            class="category-btn"
          >
            {{ category.icon }} {{ category.name }}
          </button>
        </div>

        <!-- Material Properties -->
        <div class="material-properties">
          <div class="property-section">
            <h4>{{ getCurrentCategory().name }} Properties</h4>
            
            <!-- Color Picker -->
            <div class="property-group">
              <label>Color:</label>
              <div class="color-input-group">
                <input 
                  type="color" 
                  :value="getCurrentMaterial().color"
                  @input="updateMaterialProperty('color', $event.target.value)"
                  class="color-picker"
                >
                <input 
                  type="text" 
                  :value="getCurrentMaterial().color"
                  @input="updateMaterialProperty('color', $event.target.value)"
                  class="color-text"
                  placeholder="#ffffff"
                >
              </div>
            </div>

            <!-- Texture Selection -->
            <div class="property-group">
              <label>Texture:</label>
              <div class="texture-grid">
                <div 
                  v-for="texture in availableTextures"
                  :key="texture.name"
                  @click="updateMaterialProperty('texture', texture.name)"
                  :class="{ active: getCurrentMaterial().texture === texture.name }"
                  class="texture-option"
                  :style="{ backgroundImage: `url(${texture.preview})` }"
                >
                  <span class="texture-name">{{ texture.name }}</span>
                </div>
              </div>
            </div>

            <!-- Material Properties -->
            <div class="property-group">
              <label>Opacity:</label>
              <div class="slider-group">
                <input 
                  type="range" 
                  min="0" 
                  max="1" 
                  step="0.1"
                  :value="getCurrentMaterial().opacity || 1"
                  @input="updateMaterialProperty('opacity', parseFloat($event.target.value))"
                  class="property-slider"
                >
                <span class="slider-value">{{ Math.round((getCurrentMaterial().opacity || 1) * 100) }}%</span>
              </div>
            </div>

            <div class="property-group">
              <label>Roughness:</label>
              <div class="slider-group">
                <input 
                  type="range" 
                  min="0" 
                  max="1" 
                  step="0.1"
                  :value="getCurrentMaterial().roughness || 0.5"
                  @input="updateMaterialProperty('roughness', parseFloat($event.target.value))"
                  class="property-slider"
                >
                <span class="slider-value">{{ Math.round((getCurrentMaterial().roughness || 0.5) * 100) }}%</span>
              </div>
            </div>

            <div class="property-group">
              <label>Metalness:</label>
              <div class="slider-group">
                <input 
                  type="range" 
                  min="0" 
                  max="1" 
                  step="0.1"
                  :value="getCurrentMaterial().metalness || 0"
                  @input="updateMaterialProperty('metalness', parseFloat($event.target.value))"
                  class="property-slider"
                >
                <span class="slider-value">{{ Math.round((getCurrentMaterial().metalness || 0) * 100) }}%</span>
              </div>
            </div>
          </div>

          <!-- Material Presets -->
          <div class="property-section">
            <h4>Material Presets</h4>
            <div class="preset-grid">
              <div 
                v-for="preset in materialPresets[selectedCategory]"
                :key="preset.name"
                @click="applyPreset(preset)"
                class="preset-option"
              >
                <div class="preset-preview" :style="{ backgroundColor: preset.color }"></div>
                <span class="preset-name">{{ preset.name }}</span>
              </div>
            </div>
          </div>

          <!-- Advanced Properties -->
          <div class="property-section">
            <h4>Advanced</h4>
            
            <div class="property-group">
              <label>
                <input 
                  type="checkbox" 
                  :checked="getCurrentMaterial().wireframe || false"
                  @change="updateMaterialProperty('wireframe', $event.target.checked)"
                >
                Wireframe
              </label>
            </div>

            <div class="property-group">
              <label>
                <input 
                  type="checkbox" 
                  :checked="getCurrentMaterial().transparent || false"
                  @change="updateMaterialProperty('transparent', $event.target.checked)"
                >
                Transparent
              </label>
            </div>

            <div class="property-group">
              <label>
                <input 
                  type="checkbox" 
                  :checked="getCurrentMaterial().doubleSide || false"
                  @change="updateMaterialProperty('doubleSide', $event.target.checked)"
                >
                Double Sided
              </label>
            </div>
          </div>
        </div>

        <!-- Preview -->
        <div class="material-preview">
          <h4>Preview</h4>
          <div class="preview-sphere" ref="previewContainer"></div>
          <div class="preview-info">
            <p><strong>{{ getCurrentCategory().name }}</strong></p>
            <p>Color: {{ getCurrentMaterial().color }}</p>
            <p>Texture: {{ getCurrentMaterial().texture }}</p>
          </div>
        </div>
      </div>

      <div class="panel-actions">
        <button @click="resetMaterials" class="btn btn-secondary">Reset</button>
        <button @click="saveMaterials" class="btn btn-primary">Apply Changes</button>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, reactive, computed, onMounted, onUnmounted, watch } from 'vue'
import * as THREE from 'three'

export default {
  name: 'MaterialEditorPanel',
  props: {
    materials: {
      type: Object,
      required: true
    },
    selectedObject: {
      type: Object,
      default: null
    }
  },
  emits: ['update-materials', 'close'],
  setup(props, { emit }) {
    const selectedCategory = ref('walls')
    const localMaterials = reactive({ ...props.materials })
    const previewContainer = ref(null)
    
    // Material categories
    const materialCategories = ref([
      { key: 'walls', name: 'Walls', icon: '🧱' },
      { key: 'floors', name: 'Floors', icon: '🏠' },
      { key: 'ceilings', name: 'Ceilings', icon: '🏔️' },
      { key: 'doors', name: 'Doors', icon: '🚪' },
      { key: 'windows', name: 'Windows', icon: '🪟' }
    ])

    // Available textures (in a real app, these would be actual texture files)
    const availableTextures = ref([
      { name: 'smooth', preview: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"><rect width="50" height="50" fill="%23f0f0f0"/></svg>' },
      { name: 'brick', preview: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"><defs><pattern id="brick" x="0" y="0" width="25" height="12.5" patternUnits="userSpaceOnUse"><rect width="25" height="12.5" fill="%23a0522d"/><rect width="25" height="1" fill="%23000" opacity="0.1"/></pattern></defs><rect width="50" height="50" fill="url(%23brick)"/></svg>' },
      { name: 'wood', preview: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"><rect width="50" height="50" fill="%23deb887"/><rect width="50" height="2" y="10" fill="%23000" opacity="0.1"/><rect width="50" height="2" y="25" fill="%23000" opacity="0.1"/><rect width="50" height="2" y="40" fill="%23000" opacity="0.1"/></svg>' },
      { name: 'tile', preview: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"><defs><pattern id="tile" x="0" y="0" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="%23ffffff" stroke="%23cccccc" stroke-width="0.5"/></pattern></defs><rect width="50" height="50" fill="url(%23tile)"/></svg>' },
      { name: 'concrete', preview: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"><rect width="50" height="50" fill="%23808080"/><circle cx="10" cy="10" r="1" fill="%23606060"/><circle cx="30" cy="20" r="1" fill="%23606060"/><circle cx="40" cy="35" r="1" fill="%23606060"/></svg>' },
      { name: 'marble', preview: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"><rect width="50" height="50" fill="%23f8f8ff"/><path d="M0,25 Q25,15 50,25" stroke="%23e0e0e0" stroke-width="2" fill="none"/><path d="M0,35 Q20,30 50,35" stroke="%23d0d0d0" stroke-width="1" fill="none"/></svg>' }
    ])

    // Material presets
    const materialPresets = ref({
      walls: [
        { name: 'White Paint', color: '#ffffff', texture: 'smooth', roughness: 0.3 },
        { name: 'Red Brick', color: '#a0522d', texture: 'brick', roughness: 0.8 },
        { name: 'Concrete', color: '#808080', texture: 'concrete', roughness: 0.9 },
        { name: 'Beige', color: '#f5f5dc', texture: 'smooth', roughness: 0.4 }
      ],
      floors: [
        { name: 'Oak Wood', color: '#deb887', texture: 'wood', roughness: 0.2 },
        { name: 'White Tile', color: '#ffffff', texture: 'tile', roughness: 0.1 },
        { name: 'Gray Concrete', color: '#696969', texture: 'concrete', roughness: 0.7 },
        { name: 'Marble', color: '#f8f8ff', texture: 'marble', roughness: 0.1 }
      ],
      ceilings: [
        { name: 'White Paint', color: '#ffffff', texture: 'smooth', roughness: 0.3 },
        { name: 'Off White', color: '#faf0e6', texture: 'smooth', roughness: 0.3 },
        { name: 'Light Gray', color: '#f5f5f5', texture: 'smooth', roughness: 0.3 }
      ],
      doors: [
        { name: 'Dark Wood', color: '#8b4513', texture: 'wood', roughness: 0.3 },
        { name: 'Light Wood', color: '#deb887', texture: 'wood', roughness: 0.3 },
        { name: 'White Paint', color: '#ffffff', texture: 'smooth', roughness: 0.4 }
      ],
      windows: [
        { name: 'Clear Glass', color: '#87ceeb', texture: 'smooth', opacity: 0.3, transparent: true },
        { name: 'Tinted Glass', color: '#4682b4', texture: 'smooth', opacity: 0.5, transparent: true },
        { name: 'Frosted Glass', color: '#e6f3ff', texture: 'smooth', opacity: 0.7, transparent: true }
      ]
    })

    // Three.js preview setup
    let previewScene, previewCamera, previewRenderer, previewMesh
    let previewAnimationId = null

    const initPreview = () => {
      if (!previewContainer.value) return

      // Scene
      previewScene = new THREE.Scene()
      previewScene.background = new THREE.Color(0xf0f0f0)

      // Camera
      previewCamera = new THREE.PerspectiveCamera(75, 1, 0.1, 1000)
      previewCamera.position.z = 3

      // Renderer
      previewRenderer = new THREE.WebGLRenderer({ antialias: true })
      previewRenderer.setSize(200, 200)
      previewContainer.value.appendChild(previewRenderer.domElement)

      // Sphere for preview
      const geometry = new THREE.SphereGeometry(1, 32, 32)
      const material = new THREE.MeshStandardMaterial()
      previewMesh = new THREE.Mesh(geometry, material)
      previewScene.add(previewMesh)

      // Lighting
      const ambientLight = new THREE.AmbientLight(0x404040, 0.6)
      previewScene.add(ambientLight)

      const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8)
      directionalLight.position.set(5, 5, 5)
      previewScene.add(directionalLight)

      // Animation
      const animate = () => {
        previewAnimationId = requestAnimationFrame(animate)
        if (previewMesh) {
          previewMesh.rotation.y += 0.01
        }
        previewRenderer.render(previewScene, previewCamera)
      }
      animate()

      updatePreviewMaterial()
    }

    const updatePreviewMaterial = () => {
      if (!previewMesh) return

      const currentMaterial = getCurrentMaterial()
      const material = previewMesh.material

      if (currentMaterial.color) {
        material.color.setHex(parseInt(currentMaterial.color.replace('#', '0x')))
      }

      material.roughness = currentMaterial.roughness || 0.5
      material.metalness = currentMaterial.metalness || 0
      material.opacity = currentMaterial.opacity || 1
      material.transparent = currentMaterial.transparent || false
      material.wireframe = currentMaterial.wireframe || false
    }

    // Computed
    const getCurrentCategory = () => {
      return materialCategories.value.find(cat => cat.key === selectedCategory.value) || materialCategories.value[0]
    }

    const getCurrentMaterial = () => {
      return localMaterials[selectedCategory.value] || {
        color: '#ffffff',
        texture: 'smooth',
        roughness: 0.5,
        metalness: 0,
        opacity: 1
      }
    }

    // Methods
    const updateMaterialProperty = (property, value) => {
      if (!localMaterials[selectedCategory.value]) {
        localMaterials[selectedCategory.value] = {}
      }
      localMaterials[selectedCategory.value][property] = value
      updatePreviewMaterial()
    }

    const applyPreset = (preset) => {
      localMaterials[selectedCategory.value] = { ...preset }
      updatePreviewMaterial()
    }

    const resetMaterials = () => {
      Object.assign(localMaterials, props.materials)
      updatePreviewMaterial()
    }

    const saveMaterials = () => {
      emit('update-materials', { ...localMaterials })
      emit('close')
    }

    // Watchers
    watch(selectedCategory, () => {
      updatePreviewMaterial()
    })

    onMounted(() => {
      initPreview()
    })

    onUnmounted(() => {
      if (previewAnimationId !== null) cancelAnimationFrame(previewAnimationId)
      previewAnimationId = null
      if (previewMesh) {
        previewMesh.geometry.dispose()
        previewMesh.material.dispose()
      }
      if (previewRenderer) {
        previewRenderer.dispose()
        previewRenderer.forceContextLoss()
        previewRenderer.domElement.remove()
      }
      previewScene = previewCamera = previewRenderer = previewMesh = null
    })

    return {
      selectedCategory,
      materialCategories,
      availableTextures,
      materialPresets,
      previewContainer,
      getCurrentCategory,
      getCurrentMaterial,
      updateMaterialProperty,
      applyPreset,
      resetMaterials,
      saveMaterials
    }
  }
}
</script>

<style scoped>
.material-editor-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 2rem;
}

.material-editor-panel {
  background: white;
  border-radius: 16px;
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3);
  max-width: 900px;
  width: 100%;
  max-height: 90vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.5rem 2rem;
  border-bottom: 1px solid #e9ecef;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
}

.panel-header h3 {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 600;
}

.close-btn {
  background: none;
  border: none;
  color: white;
  font-size: 1.5rem;
  cursor: pointer;
  padding: 0.5rem;
  border-radius: 50%;
  transition: background 0.2s ease;
}

.close-btn:hover {
  background: rgba(255, 255, 255, 0.2);
}

.panel-content {
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 2rem;
  padding: 2rem;
  overflow-y: auto;
  flex: 1;
}

.material-categories {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 150px;
}

.category-btn {
  padding: 0.75rem 1rem;
  border: 1px solid #e9ecef;
  background: white;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  text-align: left;
  font-size: 0.875rem;
}

.category-btn:hover {
  background: #f8f9fa;
  border-color: #667eea;
}

.category-btn.active {
  background: #667eea;
  color: white;
  border-color: #667eea;
}

.material-properties {
  display: flex;
  flex-direction: column;
  gap: 2rem;
  min-width: 350px;
}

.property-section {
  background: #f8f9fa;
  padding: 1.5rem;
  border-radius: 12px;
}

.property-section h4 {
  margin: 0 0 1rem 0;
  color: #333;
  font-size: 1.1rem;
  font-weight: 600;
}

.property-group {
  margin-bottom: 1rem;
}

.property-group label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 500;
  color: #555;
}

.color-input-group {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}

.color-picker {
  width: 50px;
  height: 40px;
  border: 1px solid #dee2e6;
  border-radius: 6px;
  cursor: pointer;
}

.color-text {
  flex: 1;
  padding: 0.5rem;
  border: 1px solid #dee2e6;
  border-radius: 6px;
}

.texture-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
}

.texture-option {
  width: 60px;
  height: 60px;
  border: 2px solid #dee2e6;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  background-size: cover;
  background-position: center;
  position: relative;
  overflow: hidden;
}

.texture-option:hover {
  border-color: #667eea;
  transform: scale(1.05);
}

.texture-option.active {
  border-color: #667eea;
  box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.3);
}

.texture-name {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  background: rgba(0, 0, 0, 0.7);
  color: white;
  font-size: 0.7rem;
  padding: 0.25rem;
  text-align: center;
}

.slider-group {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.property-slider {
  flex: 1;
  height: 4px;
  border-radius: 2px;
  background: #dee2e6;
  outline: none;
  cursor: pointer;
}

.slider-value {
  min-width: 40px;
  font-size: 0.875rem;
  color: #6c757d;
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.5rem;
}

.preset-option {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem;
  border: 1px solid #dee2e6;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.preset-option:hover {
  background: white;
  border-color: #667eea;
}

.preset-preview {
  width: 30px;
  height: 30px;
  border-radius: 4px;
  border: 1px solid #dee2e6;
}

.preset-name {
  font-size: 0.875rem;
  color: #555;
}

.material-preview {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  min-width: 200px;
}

.material-preview h4 {
  margin: 0;
  color: #333;
}

.preview-sphere {
  width: 200px;
  height: 200px;
  border: 1px solid #e9ecef;
  border-radius: 12px;
  overflow: hidden;
}

.preview-info {
  text-align: center;
  font-size: 0.875rem;
  color: #6c757d;
}

.preview-info p {
  margin: 0.25rem 0;
}

.panel-actions {
  display: flex;
  justify-content: flex-end;
  gap: 1rem;
  padding: 1.5rem 2rem;
  border-top: 1px solid #e9ecef;
  background: #f8f9fa;
}

.btn {
  padding: 0.75rem 2rem;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-weight: 500;
  font-size: 1rem;
  transition: all 0.2s ease;
}

.btn-secondary {
  background: #6c757d;
  color: white;
}

.btn-secondary:hover {
  background: #545b62;
}

.btn-primary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
}

.btn-primary:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
}

@media (max-width: 768px) {
  .material-editor-overlay {
    padding: 1rem;
  }
  
  .panel-content {
    grid-template-columns: 1fr;
    gap: 1rem;
  }
  
  .material-categories {
    flex-direction: row;
    overflow-x: auto;
    min-width: auto;
  }
  
  .texture-grid {
    grid-template-columns: repeat(4, 1fr);
  }
  
  .preset-grid {
    grid-template-columns: 1fr;
  }
}
</style>
