<template>
  <div class="editor-container">
    <!-- Toolbar -->
    <div class="toolbar">
      <div class="toolbar-section">
        <h3>Tools</h3>
        <div class="tool-group">
          <button 
            @click="setTool('wall')" 
            :class="{ active: currentTool === 'wall' }"
            class="tool-btn"
            title="Draw Walls"
          >
            📐 Wall
          </button>
          <button 
            @click="setTool('door')" 
            :class="{ active: currentTool === 'door' }"
            class="tool-btn"
            title="Add Door"
          >
            🚪 Door
          </button>
          <button 
            @click="setTool('window')" 
            :class="{ active: currentTool === 'window' }"
            class="tool-btn"
            title="Add Window"
          >
            🪟 Window
          </button>
          <!-- <button 
            @click="setTool('room')" 
            :class="{ active: currentTool === 'room' }"
            class="tool-btn"
            title="Define Room"
          >
            🏠 Room
          </button> -->
          <button 
            @click="setTool('select')" 
            :class="{ active: currentTool === 'select' }"
            class="tool-btn"
            title="Select and Move Objects - Click to select, drag to move"
          >
            👆 Select
          </button>
        </div>
      </div>

      <div class="toolbar-section">
        <h3>Actions</h3>
        <div class="tool-group">
          <button @click="uploadFloorPlan" class="tool-btn">
            📁 Upload Plan
          </button>
          <button @click="generate3D" class="tool-btn generate-btn">
            🎯 Generate 3D
          </button>
          <button @click="loadSamplePlan" class="tool-btn sample-btn">
            🏠 Sample Plan
          </button>
          <button @click="clearPlan" class="tool-btn danger-btn">
            🗑️ Clear
          </button>
        </div>
      </div>

      <div class="toolbar-section">
        <h3>View</h3>
        <div class="tool-group">
          <button 
            @click="toggleView" 
            class="tool-btn view-toggle"
          >
            {{ viewMode === '2d' ? '🎨 3D View' : '📐 2D View' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Main Content Area -->
    <div class="main-content">
      <!-- 2D Floor Plan Editor -->
      <div v-if="viewMode === '2d'" class="panel-2d">
        <FloorPlan2DEditor 
          ref="floorPlan2D"
          :current-tool="currentTool"
          :floor-plan-data="floorPlanData"
          :selected-window-model-name="drawingWindowModelName"
          @update-plan="updateFloorPlan"
          @select-door-window="openModelPicker"
        />
      </div>

      <!-- 3D Viewer -->
      <div v-if="viewMode === '3d'" class="panel-3d">
        <FloorPlan3DViewer
          ref="floorPlan3D"
          :floor-plan-data="floorPlanData"
          :materials="materials"
          @update-materials="updateMaterials"
          @update-plan="updateFloorPlan"
          @open-material-editor="showMaterialEditor = true"
        />
      </div>

      <!-- Split View -->
      <div v-if="viewMode === 'split'" class="split-view">
        <div class="split-panel left-panel">
          <h4>2D Editor</h4>
          <FloorPlan2DEditor 
            ref="floorPlan2D"
            :current-tool="currentTool"
            :floor-plan-data="floorPlanData"
            :selected-window-model-name="drawingWindowModelName"
            @update-plan="updateFloorPlan"
            @select-door-window="openModelPicker"
          />
        </div>
        <div class="split-panel right-panel">
          <h4>3D Preview</h4>
          <FloorPlan3DViewer
            ref="floorPlan3D"
            :floor-plan-data="floorPlanData"
            :materials="materials"
            @update-materials="updateMaterials"
            @update-plan="updateFloorPlan"
            @open-material-editor="showMaterialEditor = true"
          />
        </div>
      </div>
    </div>

    <!-- Material Editor Panel -->
    <MaterialEditorPanel 
      v-if="showMaterialEditor"
      :materials="materials"
      :selected-object="selectedObject"
      @update-materials="updateMaterials"
      @close="showMaterialEditor = false"
    />

    <!-- Quick Tutorial -->
    <QuickTutorial 
      @load-sample="loadSamplePlan" 
      @close="() => {}" 
    />

    <!-- Shapes Palette - Only show in 2D and split views -->
    <ShapesPalette 
      v-if="viewMode === '2d' || viewMode === 'split'"
      @shape-dragstart="handleShapeDragStart"
    />

    <!-- Upload Modal -->
    <div v-if="showUploadModal" class="modal-overlay" @click="showUploadModal = false">
      <div class="modal-content" @click.stop>
        <h3>Upload Floor Plan</h3>
        <div class="upload-area" @dragover.prevent @drop="handleFileDrop">
          <input 
            type="file" 
            ref="fileInput"
            accept="image/*"
            @change="handleFileSelect"
            style="display: none"
          >
          <div class="upload-instructions">
            <div class="upload-icon">📁</div>
            <p>Drag and drop your floor plan image here</p>
            <p>or</p>
            <button @click="$refs.fileInput.click()" class="btn btn-primary">
              Choose File
            </button>
          </div>
        </div>
        <div class="modal-actions">
          <button @click="showUploadModal = false" class="btn btn-secondary">Cancel</button>
        </div>
      </div>
    </div>

    <!-- Model Picker Modal -->
    <div v-if="modelPicker.visible" class="modal-overlay" @click="closeModelPicker">
      <div class="modal-content" @click.stop>
        <h3>{{ 
  modelPicker.kind === 'door' ? 'Select Door Model' : 
  modelPicker.kind === 'window' ? 'Select Window Model' : 
  modelPicker.kind === 'bed' || modelPicker.kind === 'Bed' ? 'Select Bed Model' :
  modelPicker.kind === 'wardrobe' || modelPicker.kind === 'Wardrobe' ? 'Select Wardrobe Model' :
  modelPicker.kind === 'table' || modelPicker.kind === 'Table' ? 'Select Table Model' :
  modelPicker.kind === 'chair' || modelPicker.kind === 'Chair' ? 'Select Chair Model' :
  modelPicker.kind === 'sofa' || modelPicker.kind === 'Sofa' ? 'Select Sofa Model' :
  'Select Model' 
}}</h3>
        <div class="models-grid">
          <div 
            v-for="m in modelPicker.models" 
            :key="m.name" 
            class="model-preview-cell"
            @click="applyModelToItem(m)"
            title="Click to select"
          >
            <ModelPreview :model="m" :width="160" :height="120" />
          </div>
        </div>
        <div class="modal-actions">
          <button @click="closeModelPicker" class="btn btn-secondary">Close</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, reactive, nextTick } from 'vue'
import FloorPlan2DEditor from '../components/FloorPlan2DEditor.vue'
import FloorPlan3DViewer from '../components/FloorPlan3DViewer.vue'
import MaterialEditorPanel from '../components/MaterialEditorPanel.vue'
import QuickTutorial from '../components/QuickTutorial.vue'
import ShapesPalette from '../components/ShapesPalette.vue'
import { loadModelsIndex, doorModelsFallback, windowModelsFallback, bedModelsFallback, tableModelsFallback, chairModelsFallback, sofaModelsFallback, wardrobeModelsFallback } from '../modelsRegistry.js'
import ModelPreview from '../components/ModelPreview.vue'

export default {
  name: 'FloorPlanEditor',
  components: {
    FloorPlan2DEditor,
    FloorPlan3DViewer,
    MaterialEditorPanel,
    QuickTutorial,
    ShapesPalette,
    ModelPreview
  },
  setup() {
    const currentTool = ref('wall')
    const viewMode = ref('2d') // '2d', '3d', 'split'
    const showMaterialEditor = ref(false)
    const showUploadModal = ref(false)
    const selectedObject = ref(null)
    const modelPicker = reactive({ visible: false, kind: 'door', item: null, models: [], resolver: null })
    const drawingWindowModelName = ref(null)

    const floorPlanData = reactive({
      walls: [],
      doors: [],
      windows: [],
      rooms: [],
      furniture: []
    })

    const materials = reactive({
      walls: { color: '#ffffff', texture: 'brick' },
      floors: { color: '#f5f5dc', texture: 'wood' },
      ceilings: { color: '#ffffff', texture: 'smooth' }
    })

    const setTool = async (tool) => {
      if (tool === 'window') {
        try {
          const picked = await new Promise((resolve) => openModelPicker({ item: null, kind: 'window', resolve }))
          if (!picked) return
          drawingWindowModelName.value = picked.name
          currentTool.value = 'window'
        } catch (_) {
          return
        }
        return
      }
      currentTool.value = tool
    }

    const toggleView = () => {
      const modes = ['2d', '3d', 'split']
      const currentIndex = modes.indexOf(viewMode.value)
      viewMode.value = modes[(currentIndex + 1) % modes.length]
    }

    const updateFloorPlan = (newData) => {
      Object.assign(floorPlanData, newData)
    }

    const updateMaterials = (newMaterials) => {
      Object.assign(materials, newMaterials)
    }

    const uploadFloorPlan = () => {
      showUploadModal.value = true
    }

    const handleFileSelect = (event) => {
      const file = event.target.files[0]
      if (file) {
        processUploadedFile(file)
      }
    }

    const handleFileDrop = (event) => {
      event.preventDefault()
      const file = event.dataTransfer.files[0]
      if (file) {
        processUploadedFile(file)
      }
    }

    const processUploadedFile = (file) => {
      showUploadModal.value = false
      processAsBackground(file)
    }

    const processAsBackground = (file) => {
      const reader = new FileReader()
      reader.onload = (e) => {
        const imageData = e.target.result
        floorPlanData.backgroundImage = imageData
        
        // Auto-switch to 2D view for editing
        viewMode.value = '2d'
        
        // Show helpful message to user
        setTimeout(() => {
          alert('✅ Floor plan uploaded as background!\n\n📝 Manual tracing mode:\n1. Use the Wall tool to trace over the walls\n2. Add doors and windows\n3. Define rooms\n4. Click "Generate 3D" to create your 3D model\n\n💡 Tip: Turn on "Show Grid" and "Snap to Grid" for better precision!')
        }, 500)
      }
      reader.readAsDataURL(file)
    }

    const generate3D = () => {
      // Check if there's any data to generate 3D from
      const hasWalls = floorPlanData.walls && floorPlanData.walls.length > 0
      const hasDoors = floorPlanData.doors && floorPlanData.doors.length > 0
      const hasWindows = floorPlanData.windows && floorPlanData.windows.length > 0
      const hasRooms = floorPlanData.rooms && floorPlanData.rooms.length > 0
      
      if (!hasWalls && !hasDoors && !hasWindows && !hasRooms) {
        alert('⚠️ No floor plan data found!\n\n📝 To create a 3D model:\n1. Use the drawing tools to create walls, doors, and windows\n2. Or upload a floor plan image and trace over it\n3. At least draw some walls to generate a 3D model\n\n💡 Tip: Start with the Wall tool to draw the room boundaries!')
        return
      }
      
      // Switch to 3D view and trigger 3D generation
      viewMode.value = '3d'
      
      // Show success message
      setTimeout(() => {
        const objectCount = (floorPlanData.walls?.length || 0) + (floorPlanData.doors?.length || 0) + (floorPlanData.windows?.length || 0) + (floorPlanData.rooms?.length || 0)
        alert(`🎉 3D Model Generated Successfully!\n\n📊 Your model contains:\n• ${floorPlanData.walls?.length || 0} walls\n• ${floorPlanData.doors?.length || 0} doors\n• ${floorPlanData.windows?.length || 0} windows\n• ${floorPlanData.rooms?.length || 0} rooms\n\n🎮 Use mouse to navigate:\n• Drag to rotate view\n• Scroll to zoom\n• Click "Materials" to customize appearance`)
      }, 1000)
    }

    const loadSamplePlan = () => {
      // Create a sample floor plan similar to a typical house layout
      const sampleData = {
        walls: [
          // Outer walls
          { id: 1, start: { x: 50, y: 50 }, end: { x: 450, y: 50 }, type: 'wall', height: 250, thickness: 15 },
          { id: 2, start: { x: 450, y: 50 }, end: { x: 450, y: 350 }, type: 'wall', height: 250, thickness: 15 },
          { id: 3, start: { x: 450, y: 350 }, end: { x: 50, y: 350 }, type: 'wall', height: 250, thickness: 15 },
          { id: 4, start: { x: 50, y: 350 }, end: { x: 50, y: 50 }, type: 'wall', height: 250, thickness: 15 },
          
          // Interior walls
          { id: 5, start: { x: 50, y: 200 }, end: { x: 250, y: 200 }, type: 'wall', height: 250, thickness: 10 },
          { id: 6, start: { x: 250, y: 50 }, end: { x: 250, y: 200 }, type: 'wall', height: 250, thickness: 10 },
          { id: 7, start: { x: 300, y: 200 }, end: { x: 450, y: 200 }, type: 'wall', height: 250, thickness: 10 },
        ],
        doors: [
          { id: 101, start: { x: 270, y: 200 }, end: { x: 290, y: 200 }, type: 'door', height: 200 },
          { id: 102, start: { x: 150, y: 50 }, end: { x: 170, y: 50 }, type: 'door', height: 200 },
          { id: 103, start: { x: 350, y: 350 }, end: { x: 370, y: 350 }, type: 'door', height: 200 },
        ],
        windows: [
          { id: 201, start: { x: 100, y: 50 }, end: { x: 130, y: 50 }, type: 'window', height: 120 },
          { id: 202, start: { x: 450, y: 120 }, end: { x: 450, y: 150 }, type: 'window', height: 120 },
          { id: 203, start: { x: 200, y: 350 }, end: { x: 230, y: 350 }, type: 'window', height: 120 },
        ],
        rooms: [
          {
            id: 301,
            type: 'room',
            points: [
              { x: 50, y: 50 }, { x: 250, y: 50 }, { x: 250, y: 200 }, { x: 50, y: 200 }
            ]
          },
          {
            id: 302,
            type: 'room',
            points: [
              { x: 250, y: 50 }, { x: 450, y: 50 }, { x: 450, y: 200 }, { x: 250, y: 200 }
            ]
          },
          {
            id: 303,
            type: 'room',
            points: [
              { x: 50, y: 200 }, { x: 450, y: 200 }, { x: 450, y: 350 }, { x: 50, y: 350 }
            ]
          }
        ],
        furniture: [
          { id: 401, type: 'Bed', position: { x: 150, y: 125 }, size: { x: 80, y: 120, z: 50 } },
          { id: 402, type: 'Table', position: { x: 350, y: 125 }, size: { x: 60, y: 60, z: 75 } },
          { id: 403, type: 'Sofa', position: { x: 250, y: 275 }, size: { x: 120, y: 60, z: 80 } },
        ],
        backgroundImage: null
      }
      
      Object.assign(floorPlanData, sampleData)
      viewMode.value = '2d'
      
      setTimeout(() => {
        alert('🏠 Sample floor plan loaded!\n\n✨ This is a basic 3-room house layout with:\n• Living room\n• Bedroom\n• Kitchen/Dining area\n\n🎯 Try clicking "Generate 3D" to see the 3D model!\n💡 You can modify any element or start fresh.')
      }, 500)
    }

    const clearPlan = () => {
      if (confirm('Are you sure you want to clear the floor plan?')) {
        Object.assign(floorPlanData, {
          walls: [],
          doors: [],
          windows: [],
          rooms: [],
          furniture: [],
          backgroundImage: null
        })
      }
    }

    const handleShapeDragStart = (shape) => {
      console.log('Shape drag started:', shape.name)
      // Optional: Could show some visual feedback here
    }

    // Model picker handlers
            const openModelPicker = async ({ item, kind, resolve }) => {
      console.log('Opening model picker for:', { item, kind })
      modelPicker.kind = kind
      modelPicker.item = item
      modelPicker.resolver = typeof resolve === 'function' ? resolve : null
      modelPicker.visible = true
      
      try {
        if (kind === 'door') {
          console.log('Loading door models...')
          modelPicker.models = await loadModelsIndex('/assets/models/doors/index.json', doorModelsFallback)
          console.log('Door models loaded:', modelPicker.models)
        } else if (kind === 'window') {
          console.log('Loading window models...')
          modelPicker.models = await loadModelsIndex('/assets/models/windows/index.json', windowModelsFallback)
          console.log('Window models loaded:', modelPicker.models)
        } else if (kind === 'bed' || kind === 'Bed') {
          console.log('Loading bed models...')
          console.log('bedModelsFallback:', bedModelsFallback)
          modelPicker.models = await loadModelsIndex('/assets/models/beds/index.json', bedModelsFallback)
          console.log('Bed models loaded:', modelPicker.models)
        } else if (kind === 'table' || kind === 'Table') {
          console.log('Loading table models...')
          console.log('tableModelsFallback:', tableModelsFallback)
          modelPicker.models = await loadModelsIndex('/assets/models/tables/index.json', tableModelsFallback)
          console.log('Table models loaded:', modelPicker.models)
        } else if (kind === 'chair' || kind === 'Chair') {
          console.log('Loading chair models...')
          console.log('chairModelsFallback:', chairModelsFallback)
          modelPicker.models = await loadModelsIndex('/assets/models/chairs/index.json', chairModelsFallback)
          console.log('Chair models loaded:', modelPicker.models)
        } else if (kind === 'sofa' || kind === 'Sofa') {
          console.log('Loading sofa models...')
          console.log('sofaModelsFallback:', sofaModelsFallback)
          modelPicker.models = await loadModelsIndex('/assets/models/sofas/index.json', sofaModelsFallback)
          console.log('Sofa models loaded:', modelPicker.models)
        } else if (kind === 'wardrobe' || kind === 'Wardrobe') {
          console.log('Loading wardrobe models...')
          console.log('wardrobeModelsFallback:', wardrobeModelsFallback)
          modelPicker.models = await loadModelsIndex('/assets/models/wardrobes/index.json', wardrobeModelsFallback)
          console.log('Sofa models loaded:', modelPicker.models)
        }
      } catch (error) {
        console.error('Error loading models:', error)
        if (kind === 'bed' || kind === 'Bed') {
          modelPicker.models = bedModelsFallback
          console.log('Using bedModelsFallback:', modelPicker.models)
        } else if (kind === 'table' || kind === 'Table') {
          modelPicker.models = tableModelsFallback
          console.log('Using tableModelsFallback:', modelPicker.models)
        } else if (kind === 'chair' || kind === 'Chair') {
          modelPicker.models = chairModelsFallback
          console.log('Using chairModelsFallback:', modelPicker.models)
        } else if (kind === 'sofa' || kind === 'Sofa') {
          modelPicker.models = sofaModelsFallback
          console.log('Using sofaModelsFallback:', modelPicker.models)
        } else if (kind === 'wardrobe' || kind === 'Wardrobe') {
          modelPicker.models = wardrobeModelsFallback
          console.log('Using wardrobeModelsFallback:', modelPicker.models)
        }
      }
      
      console.log('Final modelPicker.models:', modelPicker.models)
      console.log('Model picker state:', { visible: modelPicker.visible, kind: modelPicker.kind, item: modelPicker.item })
    }

    const closeModelPicker = () => {
      modelPicker.visible = false
      modelPicker.item = null
      modelPicker.models = []
      modelPicker.resolver = null
    }

        const applyModelToItem = (model) => {
      console.log('Applying model to item:', { model, modelPicker })
      if (!modelPicker.item) {
        // Placement-time selection: resolve back to caller
        if (typeof modelPicker.resolver === 'function') {
          try { modelPicker.resolver(model) } finally {
            modelPicker.visible = false
            modelPicker.item = null
            modelPicker.models = []
            modelPicker.resolver = null
          }
        }
        return
      }
      
      if (modelPicker.kind === 'bed' || modelPicker.kind === 'Bed') {
        console.log('Applying bed model:', model.name)
        // Handle bed model application
        const updatedList = (floorPlanData.furniture || []).map(el => {
          if (el.id === modelPicker.item.id) {
            console.log('Updating furniture item:', el)
            return { ...el, modelName: model.name }
          }
          return el
        })
        console.log('Updated furniture list:', updatedList)
        floorPlanData.furniture = updatedList
      } else if (modelPicker.kind === 'table' || modelPicker.kind === 'Table') {
        console.log('Applying table model:', model.name)
        // Handle table model application
        const updatedList = (floorPlanData.furniture || []).map(el => {
          if (el.id === modelPicker.item.id) {
            console.log('Updating furniture item:', el)
            return { ...el, modelName: model.name }
          }
          return el
        })
        console.log('Updated furniture list:', updatedList)
        floorPlanData.furniture = updatedList
      } else if (modelPicker.kind === 'chair' || modelPicker.kind === 'Chair') {
        console.log('Applying chair model:', model.name)
        // Handle chair model application
        const updatedList = (floorPlanData.furniture || []).map(el => {
          if (el.id === modelPicker.item.id) {
            console.log('Updating furniture item:', el)
            return { ...el, modelName: model.name }
          }
          return el
        })
        console.log('Updated furniture list:', updatedList)
        floorPlanData.furniture = updatedList
      } else if (modelPicker.kind === 'sofa' || modelPicker.kind === 'Sofa') {
        console.log('Applying sofa model:', model.name)
        // Handle sofa model application
        const updatedList = (floorPlanData.furniture || []).map(el => {
          if (el.id === modelPicker.item.id) {
            console.log('Updating furniture item:', el)
            return { ...el, modelName: model.name }
          }
          return el
        })
        console.log('Updated furniture list:', updatedList)
        floorPlanData.furniture = updatedList
      } else if (modelPicker.kind === 'wardrobe' || modelPicker.kind === 'Wardrobe') {
          console.log('Applying wardrobe model:', model.name)
          // Handle wardrobe model application
          const updatedList = (floorPlanData.furniture || []).map(el => {
            if (el.id === modelPicker.item.id) {
              console.log('Updating furniture item:', el)
              return { ...el, modelName: model.name }
            }
            return el
          }) 
          console.log('Updated furniture list:', updatedList)
          floorPlanData.furniture = updatedList
      }
      else {
        console.log('Applying door/window model:', model.name)
        // Handle door/window model application
        const listName = modelPicker.kind === 'door' ? 'doors' : 'windows'
        const updatedList = (floorPlanData[listName] || []).map(el => {
          if (el.id === modelPicker.item.id) {
            return { ...el, modelName: model.name }
          }
          return el
        })
        floorPlanData[listName] = updatedList
      }
      modelPicker.visible = false
      modelPicker.resolver = null
      console.log('Model picker closed')
    }

    return {
      currentTool,
      viewMode,
      showMaterialEditor,
      showUploadModal,
      selectedObject,
      modelPicker,
      drawingWindowModelName,
      floorPlanData,
      materials,
      setTool,
      toggleView,
      updateFloorPlan,
      updateMaterials,
      uploadFloorPlan,
      handleFileSelect,
      handleFileDrop,
      generate3D,
      loadSamplePlan,
      clearPlan,
      handleShapeDragStart,
      openModelPicker,
      closeModelPicker,
      applyModelToItem
    }
  }
}
</script>

<style scoped>
.editor-container {
  display: flex;
  flex-direction: column;
  height: calc(100vh - 120px);
  background: #f8f9fa;
}

.toolbar {
  display: flex;
  gap: 2rem;
  padding: 1rem 2rem;
  background: white;
  border-bottom: 1px solid #e9ecef;
  box-shadow: 0 2px 4px rgba(0,0,0,0.1);
  flex-wrap: wrap;
}

.toolbar-section {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.toolbar-section h3 {
  font-size: 0.875rem;
  color: #6c757d;
  margin: 0;
  font-weight: 600;
  text-transform: uppercase;
}

.tool-group {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.tool-btn {
  padding: 0.5rem 1rem;
  border: 1px solid #dee2e6;
  background: white;
  border-radius: 6px;
  cursor: pointer;
  font-size: 0.875rem;
  transition: all 0.2s ease;
  white-space: nowrap;
}

.tool-btn:hover {
  background: #f8f9fa;
  border-color: #adb5bd;
}

.tool-btn.active {
  background: #667eea;
  color: white;
  border-color: #667eea;
}

.generate-btn {
  background: #28a745;
  color: white;
  border-color: #28a745;
}

.generate-btn:hover {
  background: #218838;
}

.danger-btn {
  background: #dc3545;
  color: white;
  border-color: #dc3545;
}

.danger-btn:hover {
  background: #c82333;
}

.sample-btn {
  background: #6f42c1;
  color: white;
  border-color: #6f42c1;
}

.sample-btn:hover {
  background: #5a32a3;
}

.ai-btn {
  background: linear-gradient(135deg, #ff6b6b 0%, #ffd93d 100%);
  color: white;
  border-color: #ff6b6b;
  font-weight: 600;
}

.ai-btn:hover:not(:disabled) {
  background: linear-gradient(135deg, #ff5252 0%, #ffcc02 100%);
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(255, 107, 107, 0.4);
}

.ai-btn:disabled {
  background: #cccccc;
  color: #888888;
  border-color: #cccccc;
  cursor: not-allowed;
  opacity: 0.6;
}

.ai-options {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
}

.ai-sub-menu {
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(0, 0, 0, 0.8);
  color: white;
  padding: 4px 8px;
  border-radius: 4px;
  font-size: 10px;
  white-space: nowrap;
  z-index: 1000;
  margin-top: 2px;
}

.ai-sub-menu::before {
  content: '';
  position: absolute;
  top: -4px;
  left: 50%;
  transform: translateX(-50%);
  border-left: 4px solid transparent;
  border-right: 4px solid transparent;
  border-bottom: 4px solid rgba(0, 0, 0, 0.8);
}

.view-toggle {
  background: #17a2b8;
  color: white;
  border-color: #17a2b8;
}

.view-toggle:hover {
  background: #138496;
}

.main-content {
  flex: 1;
  display: flex;
  position: relative;
  overflow: hidden;
}

.panel-2d, .panel-3d {
  flex: 1;
  background: white;
  border: 1px solid #e9ecef;
  border-radius: 8px;
  margin: 1rem;
  overflow: hidden;
}

.split-view {
  display: flex;
  gap: 1rem;
  padding: 1rem;
  flex: 1;
}

.split-panel {
  flex: 1;
  background: white;
  border: 1px solid #e9ecef;
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.split-panel h4 {
  padding: 1rem;
  margin: 0;
  background: #f8f9fa;
  border-bottom: 1px solid #e9ecef;
  font-size: 1rem;
  color: #495057;
}

.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0,0,0,0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal-content {
  background: white;
  border-radius: 12px;
  padding: 2rem;
  min-width: 400px;
  max-width: 500px;
}

.models-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 1rem;
  margin-top: 1rem;
}

.model-preview-cell {
  padding: 0.25rem;
  border: 1px solid #e9ecef;
  border-radius: 10px;
  background: white;
  cursor: pointer;
  transition: all 0.2s ease;
}

.model-preview-cell:hover {
  transform: translateY(-2px);
  border-color: #667eea;
  box-shadow: 0 6px 18px rgba(0,0,0,0.08);
}

.modal-content h3 {
  margin: 0 0 1.5rem 0;
  color: #333;
}

.upload-area {
  border: 2px dashed #dee2e6;
  border-radius: 8px;
  padding: 3rem 2rem;
  text-align: center;
  transition: border-color 0.2s ease;
}

.upload-area:hover {
  border-color: #667eea;
}

.upload-instructions {
  color: #6c757d;
}

.upload-icon {
  font-size: 3rem;
  margin-bottom: 1rem;
}

.modal-actions {
  display: flex;
  gap: 1rem;
  justify-content: flex-end;
  margin-top: 2rem;
}

.btn {
  padding: 0.5rem 1rem;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-weight: 500;
  transition: all 0.2s ease;
}

.btn-primary {
  background: #667eea;
  color: white;
}

.btn-primary:hover {
  background: #5a6fd8;
}

.btn-secondary {
  background: #6c757d;
  color: white;
}

.btn-secondary:hover {
  background: #545b62;
}

@media (max-width: 768px) {
  .toolbar {
    flex-direction: column;
    gap: 1rem;
  }
  
  .split-view {
    flex-direction: column;
  }
  
  .modal-content {
    margin: 1rem;
    min-width: auto;
  }
}
</style>
