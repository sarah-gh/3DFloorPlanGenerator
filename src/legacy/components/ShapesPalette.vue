<template>
  <div class="shapes-palette" :class="{ collapsed: isCollapsed }">
    <div class="palette-header">
      <h3>📐 Shapes</h3>
      <button @click="toggleCollapse" class="collapse-btn">
        {{ isCollapsed ? '▶️' : '◀️' }}
      </button>
    </div>
    
    <div v-if="!isCollapsed" class="palette-content">
      <div class="shapes-section">
        <h4> (Rooms)</h4>
        <div class="shapes-grid">
          <div 
            v-for="shape in roomShapes" 
            :key="shape.id"
            :draggable="true"
            @dragstart="startDrag($event, shape)"
            class="shape-item"
            :title="shape.name"
          >
            <div class="shape-preview">
              <svg :viewBox="shape.viewBox" width="60" height="60">
                <path 
                  :d="shape.path" 
                  fill="rgba(102, 126, 234, 0.3)" 
                  stroke="#667eea" 
                  stroke-width="2"
                />
              </svg>
            </div>
            <span class="shape-name">{{ shape.name }}</span>
          </div>
        </div>
      </div>

      <div class="shapes-section">
        <h4> (Furniture)</h4>
        <div class="shapes-grid">
          <div 
            v-for="shape in furnitureShapes" 
            :key="shape.id"
            :draggable="true"
            @dragstart="startDrag($event, shape)"
            class="shape-item"
            :title="shape.name"
          >
            <div class="shape-preview">
              <svg :viewBox="shape.viewBox" width="60" height="60">
                <path 
                  :d="shape.path" 
                  fill="rgba(255, 107, 107, 0.3)" 
                  stroke="#ff6b6b" 
                  stroke-width="2"
                />
              </svg>
            </div>
            <span class="shape-name">{{ shape.name }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { ref } from 'vue'

export default {
  name: 'ShapesPalette',
  emits: ['shape-dragstart'],
  setup(props, { emit }) {
    const isCollapsed = ref(false)

    // Room shapes with Persian names
    const roomShapes = ref([
      {
        id: 'room-square',
        name: 'Square',
        type: 'room',
        viewBox: '0 0 100 100',
        path: 'M 10 10 L 90 10 L 90 90 L 10 90 Z',
        points: [
          { x: 0, y: 0 },
          { x: 150, y: 0 },
          { x: 150, y: 150 },
          { x: 0, y: 150 }
        ],
        dimensions: { width: 150, height: 150 }
      },
      {
        id: 'room-rectangle',
        name: 'Rectangle',
        type: 'room',
        viewBox: '0 0 120 80',
        path: 'M 10 10 L 110 10 L 110 70 L 10 70 Z',
        points: [
          { x: 0, y: 0 },
          { x: 200, y: 0 },
          { x: 200, y: 120 },
          { x: 0, y: 120 }
        ],
        dimensions: { width: 200, height: 120 }
      },
      {
        id: 'room-l-shape',
        name: 'L shape',
        type: 'room',
        viewBox: '0 0 100 100',
        path: 'M 10 10 L 60 10 L 60 40 L 90 40 L 90 90 L 10 90 Z',
        points: [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 100, y: 60 },
          { x: 160, y: 60 },
          { x: 160, y: 160 },
          { x: 0, y: 160 }
        ],
        dimensions: { width: 160, height: 160 }
      },
      {
        id: 'room-u-shape',
        name: 'U shape',
        type: 'room',
        viewBox: '0 0 100 100',
        path: 'M 10 10 L 90 10 L 90 60 L 70 60 L 70 30 L 30 30 L 30 60 L 10 60 Z',
        points: [
          { x: 0, y: 0 },
          { x: 180, y: 0 },
          { x: 180, y: 80 },
          { x: 120, y: 80 },
          { x: 120, y: 40 },
          { x: 60, y: 40 },
          { x: 60, y: 80 },
          { x: 0, y: 80 }
        ],
        dimensions: { width: 180, height: 80 }
      },
      {
        id: 'room-t-shape',
        name: 'T shape',
        type: 'room',
        viewBox: '0 0 100 100',
        path: 'M 10 10 L 90 10 L 90 40 L 60 40 L 60 90 L 40 90 L 40 40 L 10 40 Z',
        points: [
          { x: 0, y: 0 },
          { x: 180, y: 0 },
          { x: 180, y: 50 },
          { x: 110, y: 50 },
          { x: 110, y: 150 },
          { x: 70, y: 150 },
          { x: 70, y: 50 },
          { x: 0, y: 50 }
        ],
        dimensions: { width: 180, height: 150 }
      }
    ])

    // Furniture shapes with Persian names
    const furnitureShapes = ref([
      {
        id: 'furniture-table',
        name: 'Table',
        type: 'furniture',
        viewBox: '0 0 80 80',
        path: 'M 10 10 L 70 10 L 70 70 L 10 70 Z M 15 15 L 65 15 L 65 65 L 15 65 Z',
        dimensions: { width: 80, height: 80, depth: 75 }
      },
      {
        id: 'furniture-bed',
        name: 'Bed',
        type: 'furniture',
        viewBox: '0 0 100 80',
        path: 'M 5 10 L 95 10 L 95 70 L 5 70 Z M 10 15 L 90 15 L 90 65 L 10 65 Z M 15 25 L 85 25',
        dimensions: { width: 120, height: 80, depth: 50 }
      },
      {
        id: 'furniture-sofa',
        name: 'Sofa',
        type: 'furniture',
        viewBox: '0 0 120 60',
        path: 'M 10 15 L 110 15 L 110 45 L 10 45 Z M 5 10 L 15 10 L 15 50 L 5 50 Z M 105 10 L 115 10 L 115 50 L 105 50 Z',
        dimensions: { width: 140, height: 70, depth: 80 }
      },
      {
        id: 'furniture-chair',
        name: 'Chair',
        type: 'furniture',
        viewBox: '0 0 40 40',
        path: 'M 5 5 L 35 5 L 35 35 L 5 35 Z M 8 8 L 32 8 L 32 32 L 8 32 Z',
        dimensions: { width: 50, height: 50, depth: 85 }
      },
      {
        id: 'furniture-wardrobe',
        name: 'Wardrobe',
        type: 'furniture',
        viewBox: '0 0 80 40',
        path: 'M 5 5 L 75 5 L 75 35 L 5 35 Z M 40 5 L 40 35 M 20 15 L 20 25 M 60 15 L 60 25',
        dimensions: { width: 90, height: 40, depth: 180 }
      }
    ])

    const toggleCollapse = () => {
      isCollapsed.value = !isCollapsed.value
    }

    const startDrag = (event, shape) => {
      event.dataTransfer.setData('application/json', JSON.stringify(shape))
      event.dataTransfer.effectAllowed = 'copy'
      
      // Create a better drag image with enhanced visibility
      const dragImage = createDragPreview(shape)
      document.body.appendChild(dragImage)
      
      // Set the drag image with proper offset
      event.dataTransfer.setDragImage(dragImage, 50, 50)
      
      // Clean up the drag image after a short delay
      setTimeout(() => {
        if (document.body.contains(dragImage)) {
          document.body.removeChild(dragImage)
        }
      }, 500)

      emit('shape-dragstart', shape)
    }

    const createDragPreview = (shape) => {
      const preview = document.createElement('div')
      preview.style.cssText = `
        position: fixed;
        top: -1000px;
        left: -1000px;
        width: 100px;
        height: 100px;
        background: white;
        border: 3px solid #667eea;
        border-radius: 12px;
        box-shadow: 0 8px 24px rgba(0,0,0,0.3);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        font-size: 14px;
        font-weight: bold;
        color: #495057;
        z-index: 10000;
        pointer-events: none;
      `
      
      // Add SVG preview
      const svgContainer = document.createElement('div')
      svgContainer.innerHTML = `
        <svg viewBox="${shape.viewBox}" width="50" height="50" style="margin-bottom: 8px;">
          <path d="${shape.path}" fill="rgba(102, 126, 234, 0.4)" stroke="#667eea" stroke-width="2"/>
        </svg>
      `
      
      // Add shape name
      const nameElement = document.createElement('div')
      nameElement.textContent = shape.name
      nameElement.style.fontSize = '12px'
      
      preview.appendChild(svgContainer)
      preview.appendChild(nameElement)
      
      return preview
    }

    return {
      isCollapsed,
      roomShapes,
      furnitureShapes,
      toggleCollapse,
      startDrag
    }
  }
}
</script>

<style scoped>
.shapes-palette {
  position: fixed;
  top: 120px;
  right: 20px;
  width: 280px;
  background: white;
  border: 1px solid #e9ecef;
  border-radius: 12px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  z-index: 1000;
  transition: all 0.3s ease;
}

.shapes-palette.collapsed {
  width: 120px;
}

.palette-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  border-radius: 12px 12px 0 0;
}

.palette-header h3 {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

.collapse-btn {
  background: rgba(255, 255, 255, 0.2);
  border: none;
  color: white;
  padding: 0.25rem 0.5rem;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.collapse-btn:hover {
  background: rgba(255, 255, 255, 0.3);
}

.palette-content {
  max-height: 70vh;
  overflow-y: auto;
  padding: 1rem;
}

.shapes-section {
  margin-bottom: 1.5rem;
}

.shapes-section:last-child {
  margin-bottom: 0;
}

.shapes-section h4 {
  margin: 0 0 0.75rem 0;
  font-size: 0.875rem;
  color: #495057;
  font-weight: 600;
  text-align: center;
  padding: 0.5rem;
  background: #f8f9fa;
  border-radius: 6px;
}

.shapes-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.75rem;
}

.shape-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0.75rem;
  border: 2px solid #e9ecef;
  border-radius: 8px;
  cursor: grab;
  transition: all 0.2s ease;
  background: white;
  position: relative;
}

.shape-item:hover {
  border-color: #667eea;
  background: #f8f9fa;
  transform: translateY(-2px);
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
}

.shape-item:active {
  cursor: grabbing;
  transform: translateY(0);
}

.shape-preview {
  margin-bottom: 0.5rem;
}

.shape-preview svg {
  border-radius: 4px;
}

.shape-name {
  font-size: 0.75rem;
  font-weight: 500;
  color: #495057;
  text-align: center;
  line-height: 1.2;
}

/* Custom scrollbar */
.palette-content::-webkit-scrollbar {
  width: 4px;
}

.palette-content::-webkit-scrollbar-track {
  background: #f8f9fa;
  border-radius: 2px;
}

.palette-content::-webkit-scrollbar-thumb {
  background: #dee2e6;
  border-radius: 2px;
}

.palette-content::-webkit-scrollbar-thumb:hover {
  background: #adb5bd;
}

/* Mobile responsiveness */
@media (max-width: 768px) {
  .shapes-palette {
    position: relative;
    right: auto;
    top: auto;
    width: 100%;
    margin: 1rem;
    border-radius: 8px;
  }

  .shapes-palette.collapsed {
    width: 100%;
  }

  .palette-content {
    max-height: 40vh;
  }

  .shapes-grid {
    grid-template-columns: repeat(3, 1fr);
    gap: 0.5rem;
  }

  .shape-item {
    padding: 0.5rem;
  }

  .shape-preview svg {
    width: 40px;
    height: 40px;
  }

  .shape-name {
    font-size: 0.7rem;
  }
}

@media (max-width: 480px) {
  .shapes-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
