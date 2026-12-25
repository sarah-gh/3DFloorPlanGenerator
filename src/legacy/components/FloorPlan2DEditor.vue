<template>
  <div class="floor-plan-2d">
    <div 
      class="canvas-container" 
      :class="{ moving: isMovingObject }"
      :data-tool="currentTool" 
      ref="canvasContainer"
    >
      <canvas 
        ref="canvas"
        @mousedown="onCanvasMouseDown"
        @mousemove="onCanvasMouseMove"
        @mouseup="onCanvasMouseUp"
        @mouseleave="onCanvasMouseLeave"
        @dblclick="onCanvasDoubleClick"
        @contextmenu.prevent
        @dragover.prevent="handleDragOver"
        @drop.prevent="handleDrop"
        class="drawing-canvas"
      ></canvas>
      
      <!-- Background image if uploaded -->
      <canvas 
        v-if="floorPlanData.backgroundImage"
        ref="backgroundCanvas"
        class="background-canvas"
      ></canvas>

      <!-- Grid overlay -->
      <div class="grid-overlay" v-if="showGrid"></div>
    </div>

    <!-- Canvas Controls -->
    <div class="canvas-controls">
      <div class="control-group">
        <label>
          <input type="checkbox" v-model="showGrid"> Show Grid
        </label>
        <label>
          <input type="checkbox" v-model="snapToGrid"> Snap to Grid
        </label>
      </div>
      
      <div class="control-group">
        <button @click="zoomIn" class="control-btn">🔍+</button>
        <button @click="zoomOut" class="control-btn">🔍-</button>
        <button @click="resetZoom" class="control-btn">📐</button>
      </div>

      <div class="control-group">
        <span class="zoom-level">{{ Math.round(zoom * 100) }}%</span>
      </div>
    </div>

    <!-- Status Bar -->
    <div class="status-bar">
      <span>Tool: {{ currentTool }}</span>
      <span>{{ statusMessage }}</span>
      <span v-if="selectedObjects && selectedObjects.length > 1">Selected: {{ selectedObjects.length }} items</span>
      <span v-if="selectedObject">Selected: {{ selectedObject.name || selectedObject.type }}</span>
      <span>Objects: {{ totalObjects }}</span>
    </div>

    <!-- Wall Texture Selector Modal -->
    <WallTextureSelector 
      :isVisible="showWallTextureSelector"
      :selectedWall="selectedWallForTexture"
      @close="closeWallTextureSelector"
      @apply-textures="applyWallTextures"
    />
  </div>
</template>

<script>
import { ref, onMounted, onUnmounted, watch, computed, nextTick } from 'vue'
import WallTextureSelector from './WallTextureSelector.vue'

export default {
  name: 'FloorPlan2DEditor',
  components: {
    WallTextureSelector
  },
  props: {
    currentTool: {
      type: String,
      default: 'wall'
    },
    floorPlanData: {
      type: Object,
      required: true
    },
    selectedWindowModelName: {
      type: String,
      default: null
    }
  },
  emits: ['update-plan','select-door-window'],
  setup(props, { emit }) {
    const canvas = ref(null)
    const backgroundCanvas = ref(null)
    const canvasContainer = ref(null)
    const ctx = ref(null)
    const backgroundCtx = ref(null)
    
    // Drawing state
    const isDrawing = ref(false)
    const startPoint = ref({ x: 0, y: 0 })
    const currentPoint = ref({ x: 0, y: 0 })
    const zoom = ref(1)
    const panOffset = ref({ x: 0, y: 0 })
    
    // Door preview state (like shapes)
    const isDoorPreview = ref(false)
    const doorPreviewPos = ref({ x: 0, y: 0 })
    const doorStandardSize = { width: 60, height: 100 } // Reasonable door size that fits wall height
    // Window preview state
    const isWindowPreview = ref(false)
    const windowPreviewPos = ref({ x: 0, y: 0 })
    
    // Selection and moving state
    const selectedObject = ref(null)
    const selectedObjects = ref([])
    const isMovingObject = ref(false)
    const moveOffset = ref({ x: 0, y: 0 })
    const isResizingLine = ref(false)
    const resizingHandle = ref(null) // 'start' | 'end'
    const isMovingLine = ref(false)
    const lineDragStart = ref({ x: 0, y: 0 })
    const lineOriginal = ref({ start: null, end: null })
    const isResizingRoomCorner = ref(false)
    const resizingRoomCornerIndex = ref(-1)
    const pendingClick = ref(null) // doors/windows/furniture: click opens model picker, drag moves
    const moveStart = ref({ x: 0, y: 0 })
    const moveOriginal = ref(null) // deep snapshot of the object being moved (rooms/furniture)
    const DRAG_THRESHOLD = 5
    const HIT_TOLERANCE = 8 // world units, applied to raw (unsnapped) pointer position
    const HANDLE_RADIUS = 10
    
    // Multi-select and marquee selection
    const isMarqueeSelecting = ref(false)
    const marqueeStart = ref({ x: 0, y: 0 })
    const marqueeCurrent = ref({ x: 0, y: 0 })

    // Group move state
    const isGroupMoving = ref(false)
    const groupDragStart = ref({ x: 0, y: 0 })
    const groupOriginals = ref([])

    // Group scaling state (uniform scaling)
    const isScalingSelection = ref(false)
    const scalingCenter = ref({ x: 0, y: 0 })
    const scalingStartPoint = ref({ x: 0, y: 0 })
    const scalingStartDistance = ref(1)
    const scalingOriginalBounds = ref({ x: 0, y: 0, width: 0, height: 0 })
    
    // UI state
    const showGrid = ref(true)
    const snapToGrid = ref(true)
    const gridSize = ref(20)
    
    // Wall texture selector state
    const showWallTextureSelector = ref(false)
    const selectedWallForTexture = ref(null)
    const statusMessage = ref('Ready to draw')

    // Computed
    const totalObjects = computed(() => {
      return (props.floorPlanData.walls?.length || 0) +
             (props.floorPlanData.doors?.length || 0) +
             (props.floorPlanData.windows?.length || 0) +
             (props.floorPlanData.rooms?.length || 0) +
             (props.floorPlanData.furniture?.length || 0)
    })

    // Initialize canvas
    const initCanvas = () => {
      if (!canvas.value || !canvasContainer.value) return

      const container = canvasContainer.value
      const rect = container.getBoundingClientRect()
      
      canvas.value.width = rect.width
      canvas.value.height = rect.height
      
      if (backgroundCanvas.value) {
        backgroundCanvas.value.width = rect.width
        backgroundCanvas.value.height = rect.height
      }

      ctx.value = canvas.value.getContext('2d')
      if (backgroundCanvas.value) {
        backgroundCtx.value = backgroundCanvas.value.getContext('2d')
      }

      setupCanvas()
      redraw()
      loadBackgroundImage()
    }

    const setupCanvas = () => {
      if (!ctx.value) return
      
      ctx.value.lineCap = 'round'
      ctx.value.lineJoin = 'round'
      ctx.value.lineWidth = 2
    }

    // Background image handling
    const loadBackgroundImage = async () => {
      if (!props.floorPlanData.backgroundImage) return
      // The background canvas is v-if'd in, so it may not exist yet when the image arrives
      await nextTick()
      if (!backgroundCanvas.value || !canvas.value) return
      if (backgroundCanvas.value.width !== canvas.value.width || backgroundCanvas.value.height !== canvas.value.height) {
        backgroundCanvas.value.width = canvas.value.width
        backgroundCanvas.value.height = canvas.value.height
      }
      backgroundCtx.value = backgroundCanvas.value.getContext('2d')

      const img = new Image()
      img.onload = () => {
        if (!backgroundCtx.value || !backgroundCanvas.value) return
        backgroundCtx.value.clearRect(0, 0, backgroundCanvas.value.width, backgroundCanvas.value.height)
        backgroundCtx.value.globalAlpha = 0.5
        backgroundCtx.value.drawImage(img, 0, 0, backgroundCanvas.value.width, backgroundCanvas.value.height)
        backgroundCtx.value.globalAlpha = 1
      }
      img.src = props.floorPlanData.backgroundImage
    }

    // Drawing functions
    // Pointer position in world units, without grid snapping. Use this for hit-testing.
    const getRawPos = (event) => {
      const rect = canvas.value.getBoundingClientRect()
      return {
        x: (event.clientX - rect.left - panOffset.value.x) / zoom.value,
        y: (event.clientY - rect.top - panOffset.value.y) / zoom.value
      }
    }

    const snapPoint = (p) => {
      if (!snapToGrid.value) return { x: p.x, y: p.y }
      return {
        x: Math.round(p.x / gridSize.value) * gridSize.value,
        y: Math.round(p.y / gridSize.value) * gridSize.value
      }
    }

    // Snapped pointer position. Use this for creating, moving and resizing.
    const getMousePos = (event) => snapPoint(getRawPos(event))

    // Deep copy of a plan element (plain data only) so live edits never mutate props
    const cloneData = (obj) => JSON.parse(JSON.stringify(obj))

    const snapshotSelection = () => selectedObjects.value.map(o => cloneData(o))

    const startDrawing = (event) => {
      if (event.button !== 0) return // Only left click

      const raw = getRawPos(event)
      const pos = snapPoint(raw)
      const hasMultiSelectModifier = event.shiftKey || event.ctrlKey || event.metaKey

      // First: if select tool, prioritize room corner resizing
      if (props.currentTool === 'select') {
        // Check scale handle on group bounds first
        if (selectedObjects.value.length > 1) {
          const bounds = getSelectionBounds()
          if (bounds) {
            const handleSize = 10
            const hx = bounds.x + bounds.width
            const hy = bounds.y + bounds.height
            if (raw.x >= hx - handleSize && raw.x <= hx && raw.y >= hy - handleSize && raw.y <= hy) {
              // Begin scaling
              isScalingSelection.value = true
              scalingOriginalBounds.value = { ...bounds }
              scalingCenter.value = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
              scalingStartPoint.value = { ...raw }
              scalingStartDistance.value = Math.max(1, Math.hypot(raw.x - scalingCenter.value.x, raw.y - scalingCenter.value.y))
              groupOriginals.value = snapshotSelection()
              statusMessage.value = `Scaling ${selectedObjects.value.length} item(s)...`
              redraw()
              return
            }
          }
        }

        const roomCornerHit = getRoomCornerHandleAtPosition(raw)
        if (roomCornerHit) {
          selectedObjects.value = [roomCornerHit.object]
          selectedObject.value = roomCornerHit.object
          isResizingRoomCorner.value = true
          resizingRoomCornerIndex.value = roomCornerHit.index
          isMovingObject.value = false
          isMovingLine.value = false
          isResizingLine.value = false
          statusMessage.value = `Adjusting room corner...`
          redraw()
          return
        }
      }

      // If not room corner, check line-end resizing (walls/doors/windows)
      if (props.currentTool === 'select') {
        const handleHit = getLineHandleAtPosition(raw)
        if (handleHit) {
          selectedObjects.value = [handleHit.object]
          selectedObject.value = handleHit.object
          isMovingObject.value = false
          isResizingLine.value = true
          resizingHandle.value = handleHit.handle
          statusMessage.value = `Resizing ${handleHit.object.type} (${handleHit.handle})...`
          redraw()
          return
        }
      }

      // Check if clicking on an existing object for selection/moving
      const clickedObject = getObjectAtPosition(raw)

      if (clickedObject && props.currentTool === 'select') {
        // Multi-select with modifier keys
        if (hasMultiSelectModifier) {
          const exists = selectedObjects.value.find(o => o.id === clickedObject.id && o.objectType === clickedObject.objectType)
          if (exists) {
            selectedObjects.value = selectedObjects.value.filter(o => !(o.id === clickedObject.id && o.objectType === clickedObject.objectType))
          } else {
            selectedObjects.value = [...selectedObjects.value, clickedObject]
          }
          selectedObject.value = selectedObjects.value.length === 1 ? selectedObjects.value[0] : null
          statusMessage.value = `Selected ${selectedObjects.value.length} item(s)`
          redraw()
          return
        }

        // If clicked object is already in a multi-selection, begin group move
        if (selectedObjects.value.length > 1 && selectedObjects.value.some(o => o.id === clickedObject.id && o.objectType === clickedObject.objectType)) {
          isGroupMoving.value = true
          groupDragStart.value = { ...pos }
          groupOriginals.value = snapshotSelection()
          statusMessage.value = `Moving ${selectedObjects.value.length} item(s)...`
          redraw()
          return
        }

        selectedObjects.value = [clickedObject]
        selectedObject.value = clickedObject

        // Doors, windows and furniture: a click (no drag) opens the model picker, a drag moves the item
        if (clickedObject.objectType === 'doors' || clickedObject.objectType === 'windows' || clickedObject.objectType === 'furniture') {
          pendingClick.value = clickedObject
          lineDragStart.value = { ...raw }
          moveStart.value = { ...pos }
          if (clickedObject.start && clickedObject.end) {
            lineOriginal.value = {
              start: { ...clickedObject.start },
              end: { ...clickedObject.end }
            }
          }
          moveOriginal.value = cloneData(clickedObject)
          statusMessage.value = `Selected ${clickedObject.type}`
          redraw()
          return
        }

        // Free walls (room walls are skipped by hit-testing): drag to move, double-click for textures
        if (clickedObject.objectType === 'walls') {
          isMovingLine.value = true
          lineDragStart.value = { ...pos }
          lineOriginal.value = {
            start: { ...clickedObject.start },
            end: { ...clickedObject.end }
          }
          statusMessage.value = 'Drag to move wall · double-click to change texture'
          redraw()
          return
        }

        // Rooms: drag to move (points, plus position when present)
        if (clickedObject.objectType === 'rooms') {
          isMovingObject.value = true
          moveStart.value = { ...pos }
          moveOriginal.value = cloneData(clickedObject)
          statusMessage.value = `Moving ${clickedObject.name || clickedObject.type}...`
          redraw()
          return
        }

        statusMessage.value = `Selected ${clickedObject.name || clickedObject.type}`
        redraw()
        return
      }

      // Clear selection if clicking elsewhere or using drawing tools
      if (props.currentTool !== 'select') {
        selectedObjects.value = []
        selectedObject.value = null
        redraw()
      } else if (!clickedObject) {
        // With select tool and empty space: if clicking inside selection bounds, start group move; else begin marquee
        const bounds = getSelectionBounds()
        const inside = bounds && raw.x >= bounds.x && raw.x <= bounds.x + bounds.width && raw.y >= bounds.y && raw.y <= bounds.y + bounds.height
        if (inside) {
          isGroupMoving.value = true
          groupDragStart.value = { ...pos }
          groupOriginals.value = snapshotSelection()
          statusMessage.value = `Moving ${selectedObjects.value.length} item(s)...`
          redraw()
          return
        }
        // start marquee selection
        isMarqueeSelecting.value = true
        marqueeStart.value = { ...raw }
        marqueeCurrent.value = { ...raw }
        statusMessage.value = 'Selecting...'
        redraw()
        return
      }

      // Continue with drawing if not selecting
      if (props.currentTool !== 'select') {
        // Special handling for door tool - click to place instead of drag to draw
        if (props.currentTool === 'door') {
          createDoorAtPosition(pos)
          statusMessage.value = 'Door placed'
          return
        }
        // Special handling for window tool - click to place using preset size
        if (props.currentTool === 'window') {
          createWindowAtPosition(pos)
          statusMessage.value = 'Window placed'
          return
        }
        
        startPoint.value = pos
        currentPoint.value = pos
        isDrawing.value = true
        statusMessage.value = `Drawing ${props.currentTool}...`
      }
    }

    const updateDrawing = (event) => {
      const raw = getRawPos(event)
      const pos = snapPoint(raw)

      // Handle door preview when door tool is selected
      if (props.currentTool === 'door') {
        isDoorPreview.value = true
        doorPreviewPos.value = { ...pos }
        statusMessage.value = 'Click to place door'
        redraw()
        return
      }
      // Handle window preview when window tool is selected
      if (props.currentTool === 'window') {
        isWindowPreview.value = true
        windowPreviewPos.value = { ...pos }
        statusMessage.value = 'Click to place window'
        redraw()
        return
      }

      // Handle marquee selection update
      if (isMarqueeSelecting.value) {
        marqueeCurrent.value = { ...raw }
        statusMessage.value = 'Selecting...'
        redraw()
        return
      }

      // Handle group move
      if (isGroupMoving.value && selectedObjects.value.length > 0) {
        const dx = pos.x - groupDragStart.value.x
        const dy = pos.y - groupDragStart.value.y
        selectedObjects.value = groupOriginals.value.map(orig => translateObject(orig, dx, dy))
        statusMessage.value = `Moving ${selectedObjects.value.length} item(s)...`
        redraw()
        return
      }

      // Handle group scaling (uniform around center)
      if (isScalingSelection.value && selectedObjects.value.length > 0) {
        const currentDistance = Math.max(1, Math.hypot(raw.x - scalingCenter.value.x, raw.y - scalingCenter.value.y))
        const scale = currentDistance / scalingStartDistance.value
        selectedObjects.value = groupOriginals.value.map(orig => scaleObjectFromCenter(orig, scalingCenter.value, scale))
        statusMessage.value = `Scaling x${scale.toFixed(2)} (${selectedObjects.value.length})`
        redraw()
        return
      }

      // Handle resizing a room corner (selectedObject is a deep copy, so props are untouched until commit)
      if (isResizingRoomCorner.value && selectedObject.value && selectedObject.value.objectType === 'rooms' && Array.isArray(selectedObject.value.points)) {
        const idx = resizingRoomCornerIndex.value
        if (idx >= 0 && idx < selectedObject.value.points.length) {
          selectedObject.value.points[idx] = { ...pos }
        }
        statusMessage.value = 'Adjusting room corner...'
        redraw()
        return
      }

      // Pending click on door/window/furniture: start moving only once the drag threshold is exceeded
      if (pendingClick.value) {
        const dist = Math.hypot(raw.x - lineDragStart.value.x, raw.y - lineDragStart.value.y)
        if (dist < DRAG_THRESHOLD) return
        const item = pendingClick.value
        pendingClick.value = null
        selectedObject.value = item
        if (item.objectType === 'furniture') {
          isMovingObject.value = true
        } else {
          isMovingLine.value = true
          lineDragStart.value = { ...moveStart.value }
        }
      }

      // Handle moving entire line (walls/doors/windows)
      if (isMovingLine.value && selectedObject.value && (selectedObject.value.objectType === 'walls' || selectedObject.value.objectType === 'doors' || selectedObject.value.objectType === 'windows')) {
        const dx = pos.x - lineDragStart.value.x
        const dy = pos.y - lineDragStart.value.y
        selectedObject.value.start = {
          x: lineOriginal.value.start.x + dx,
          y: lineOriginal.value.start.y + dy
        }
        selectedObject.value.end = {
          x: lineOriginal.value.end.x + dx,
          y: lineOriginal.value.end.y + dy
        }
        statusMessage.value = `Moving ${selectedObject.value.type}...`
        redraw()
        return
      }

      // Handle line endpoint resizing
      if (isResizingLine.value && selectedObject.value && (selectedObject.value.objectType === 'walls' || selectedObject.value.objectType === 'doors' || selectedObject.value.objectType === 'windows')) {
        if (resizingHandle.value === 'start') {
          selectedObject.value.start = { ...pos }
        } else if (resizingHandle.value === 'end') {
          selectedObject.value.end = { ...pos }
        }
        statusMessage.value = `Resizing ${selectedObject.value.type}...`
        redraw()
        return
      }

      // Handle moving selected object (rooms/furniture) relative to the drag start snapshot
      if (isMovingObject.value && selectedObject.value && moveOriginal.value) {
        const dx = pos.x - moveStart.value.x
        const dy = pos.y - moveStart.value.y
        const moved = translateObject(moveOriginal.value, dx, dy)
        selectedObject.value = moved
        selectedObjects.value = [moved]
        statusMessage.value = `Moving ${moved.name || moved.type}...`
        redraw()
        return
      }

      // Handle drawing
      if (!isDrawing.value) return
      currentPoint.value = pos
      redraw()
      drawPreview()
    }

    // Returns a translated deep copy of a plan element
    const translateObject = (orig, dx, dy) => {
      const obj = cloneData(orig)
      if (obj.start && obj.end) {
        obj.start = { x: orig.start.x + dx, y: orig.start.y + dy }
        obj.end = { x: orig.end.x + dx, y: orig.end.y + dy }
        return obj
      }
      if (Array.isArray(orig.points)) {
        obj.points = orig.points.map(p => ({ x: p.x + dx, y: p.y + dy }))
      }
      if (orig.position) {
        obj.position = { x: orig.position.x + dx, y: orig.position.y + dy }
      }
      return obj
    }

    const endDrawing = (event) => {
      const raw = getRawPos(event)
      // Finish marquee selection
      if (isMarqueeSelecting.value) {
        isMarqueeSelecting.value = false
        const x1 = Math.min(marqueeStart.value.x, marqueeCurrent.value.x)
        const y1 = Math.min(marqueeStart.value.y, marqueeCurrent.value.y)
        const x2 = Math.max(marqueeStart.value.x, marqueeCurrent.value.x)
        const y2 = Math.max(marqueeStart.value.y, marqueeCurrent.value.y)
        const rect = { x: x1, y: y1, width: x2 - x1, height: y2 - y1 }

        const found = []
        props.floorPlanData.doors?.forEach(door => {
          if (segmentIntersectsRect(door.start, door.end, rect)) {
            found.push({ ...cloneData(door), objectType: 'doors', type: 'door' })
          }
        })
        props.floorPlanData.windows?.forEach(wnd => {
          if (segmentIntersectsRect(wnd.start, wnd.end, rect)) {
            found.push({ ...cloneData(wnd), objectType: 'windows', type: 'window' })
          }
        })
        props.floorPlanData.walls?.forEach(wall => {
          if (wall.roomId) return
          if (segmentIntersectsRect(wall.start, wall.end, rect)) {
            found.push({ ...cloneData(wall), objectType: 'walls', type: 'wall' })
          }
        })
        props.floorPlanData.furniture?.forEach(f => {
          const fb = { x: f.position.x, y: f.position.y, width: f.size.x, height: f.size.y }
          const overlap = !(fb.x > rect.x + rect.width ||
                           fb.x + fb.width < rect.x ||
                           fb.y > rect.y + rect.height ||
                           fb.y + fb.height < rect.y)
          if (overlap) found.push({ ...cloneData(f), objectType: 'furniture' })
        })
        props.floorPlanData.rooms?.forEach(r => {
          const xs = (r.points || []).map(p => p.x)
          const ys = (r.points || []).map(p => p.y)
          if (xs.length && ys.length) {
            const rb = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) }
            const overlap = !(rb.x > rect.x + rect.width ||
                             rb.x + rb.width < rect.x ||
                             rb.y > rect.y + rect.height ||
                             rb.y + rb.height < rect.y)
            if (overlap) found.push({ ...cloneData(r), objectType: 'rooms' })
          }
        })

        selectedObjects.value = found
        selectedObject.value = found.length === 1 ? found[0] : null
        statusMessage.value = found.length ? `Selected ${found.length} item(s)` : 'No items selected'
        redraw()
        return
      }

      // Finish scaling: commit all
      if (isScalingSelection.value) {
        isScalingSelection.value = false
        selectedObjects.value.forEach(obj => {
          if (obj.start && obj.end) {
            updateLineObjectInFloorPlan(obj, obj.objectType)
          } else if (obj.objectType === 'furniture') {
            const updatedData = { ...props.floorPlanData }
            const idx = updatedData.furniture.findIndex(it => it.id === obj.id)
            if (idx !== -1) {
              updatedData.furniture[idx] = { ...updatedData.furniture[idx], position: obj.position, size: obj.size }
            }
            emit('update-plan', updatedData)
          } else {
            updateObjectInFloorPlan(obj)
          }
        })
        statusMessage.value = `${selectedObjects.value.length} item(s) scaled`
        redraw()
        return
      }

      // Finish group move: commit to data
      if (isGroupMoving.value) {
        isGroupMoving.value = false
        selectedObjects.value.forEach(obj => {
          if (obj.start && obj.end) {
            updateLineObjectInFloorPlan(obj, obj.objectType)
          } else {
            updateObjectInFloorPlan(obj)
          }
        })
        statusMessage.value = `${selectedObjects.value.length} item(s) moved`
        redraw()
        return
      }
      // Finish room corner resizing
      if (isResizingRoomCorner.value && selectedObject.value && selectedObject.value.objectType === 'rooms') {
        isResizingRoomCorner.value = false
        resizingRoomCornerIndex.value = -1
        updateObjectInFloorPlan(selectedObject.value)
        statusMessage.value = 'Room reshaped'
        redraw()
        return
      }

      // Finish line endpoint resizing
      if (isResizingLine.value && selectedObject.value && (selectedObject.value.objectType === 'walls' || selectedObject.value.objectType === 'doors' || selectedObject.value.objectType === 'windows')) {
        isResizingLine.value = false
        const objType = selectedObject.value.objectType
        updateLineObjectInFloorPlan(selectedObject.value, objType)
        statusMessage.value = `${selectedObject.value.type} resized`
        redraw()
        return
      }

      // Finish moving entire line
      if (isMovingLine.value && selectedObject.value && (selectedObject.value.objectType === 'walls' || selectedObject.value.objectType === 'doors' || selectedObject.value.objectType === 'windows')) {
        isMovingLine.value = false
        const obj = selectedObject.value
        const moved = !lineOriginal.value ||
          obj.start.x !== lineOriginal.value.start.x || obj.start.y !== lineOriginal.value.start.y ||
          obj.end.x !== lineOriginal.value.end.x || obj.end.y !== lineOriginal.value.end.y
        if (moved) {
          updateLineObjectInFloorPlan(obj, obj.objectType)
          statusMessage.value = `${obj.type} moved`
        } else {
          statusMessage.value = `Selected ${obj.type} · double-click to change texture`
        }
        redraw()
        return
      }

      // A pending click on a door/window/furniture that never became a drag: open the model picker
      if (pendingClick.value) {
        const item = pendingClick.value
        pendingClick.value = null
        emit('select-door-window', { item, kind: item.type })
        statusMessage.value = `Selected ${item.type}`
        redraw()
        return
      }

      // Handle ending object movement (rooms/furniture)
      if (isMovingObject.value && selectedObject.value) {
        isMovingObject.value = false
        const moved = JSON.stringify(selectedObject.value.position) !== JSON.stringify(moveOriginal.value?.position) ||
          JSON.stringify(selectedObject.value.points) !== JSON.stringify(moveOriginal.value?.points)
        moveOriginal.value = null
        if (moved) {
          updateObjectInFloorPlan(selectedObject.value)
          statusMessage.value = `${selectedObject.value.name || selectedObject.value.type} moved`
        } else {
          statusMessage.value = `Selected ${selectedObject.value.name || selectedObject.value.type}`
        }
        redraw()
        return
      }

      // Reset door/window preview when finishing a draw gesture
      if (props.currentTool === 'door') {
        isDoorPreview.value = false
        redraw()
        return
      }
      if (props.currentTool === 'window') {
        isWindowPreview.value = false
        redraw()
        return
      }

      if (!isDrawing.value) return

      const endPos = snapPoint(raw)
      isDrawing.value = false

      // Only create object if there's actual movement
      const distance = Math.sqrt(
        Math.pow(endPos.x - startPoint.value.x, 2) +
        Math.pow(endPos.y - startPoint.value.y, 2)
      )

      if (distance < 5) {
        redraw()
        return
      }

      createObject(startPoint.value, endPos)
      statusMessage.value = `${props.currentTool} added`
    }

    // True when any press-drag-release gesture is in progress
    const isPointerGestureActive = () =>
      isDrawing.value || isMarqueeSelecting.value || isGroupMoving.value || isScalingSelection.value ||
      isResizingRoomCorner.value || isResizingLine.value || isMovingLine.value || isMovingObject.value ||
      !!pendingClick.value

    // While a gesture is active, track the pointer on window so releasing outside the canvas still ends it
    let windowDragListenersAttached = false
    const attachWindowDragListeners = () => {
      if (windowDragListenersAttached) return
      window.addEventListener('mousemove', updateDrawing)
      window.addEventListener('mouseup', onWindowMouseUp)
      windowDragListenersAttached = true
    }
    const detachWindowDragListeners = () => {
      if (!windowDragListenersAttached) return
      window.removeEventListener('mousemove', updateDrawing)
      window.removeEventListener('mouseup', onWindowMouseUp)
      windowDragListenersAttached = false
    }
    const onWindowMouseUp = (event) => {
      detachWindowDragListeners()
      endDrawing(event)
    }

    const onCanvasMouseDown = (event) => {
      startDrawing(event)
      if (isPointerGestureActive()) attachWindowDragListeners()
    }
    const onCanvasMouseMove = (event) => {
      // During a gesture the window listener already handles movement
      if (windowDragListenersAttached) return
      updateDrawing(event)
    }
    const onCanvasMouseUp = (event) => {
      // During a gesture the window listener handles the release
      if (windowDragListenersAttached) return
      endDrawing(event)
    }
    const onCanvasMouseLeave = () => {
      if (isDoorPreview.value || isWindowPreview.value) {
        isDoorPreview.value = false
        isWindowPreview.value = false
        redraw()
      }
    }

    // Double-click a wall (free or room wall) to choose its textures
    const onCanvasDoubleClick = (event) => {
      if (props.currentTool !== 'select') return
      const raw = getRawPos(event)
      const wall = (props.floorPlanData.walls || []).find(w => isPointNearSegment(raw, w.start, w.end, HIT_TOLERANCE))
      if (!wall) return
      selectedWallForTexture.value = wall
      showWallTextureSelector.value = true
      statusMessage.value = 'Opening texture selector for wall...'
    }

    const segmentIntersectsRect = (a, b, rect) => {
      const inside = (p) => p.x >= rect.x && p.x <= rect.x + rect.width && p.y >= rect.y && p.y <= rect.y + rect.height
      if (inside(a) || inside(b)) return true
      const corners = [
        { x: rect.x, y: rect.y },
        { x: rect.x + rect.width, y: rect.y },
        { x: rect.x + rect.width, y: rect.y + rect.height },
        { x: rect.x, y: rect.y + rect.height }
      ]
      for (let i = 0; i < 4; i++) {
        if (segmentsIntersect(a, b, corners[i], corners[(i + 1) % 4])) return true
      }
      return false
    }

    const segmentsIntersect = (p1, p2, p3, p4) => {
      const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
      const d1 = cross(p3, p4, p1)
      const d2 = cross(p3, p4, p2)
      const d3 = cross(p1, p2, p3)
      const d4 = cross(p1, p2, p4)
      return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0))
    }

    const findNearestWall = (pos) => {
      if (!props.floorPlanData.walls || props.floorPlanData.walls.length === 0) return null
      
      let nearestWall = null
      let minDistance = Infinity
      
      for (const wall of props.floorPlanData.walls) {
        const distance = getDistanceToLineSegment(pos, wall.start, wall.end)
        if (distance < minDistance && distance < 30) { // Within 30 units of a wall
          minDistance = distance
          nearestWall = wall
        }
      }
      
      return nearestWall
    }

    const getDistanceToLineSegment = (point, lineStart, lineEnd) => {
      const A = point.x - lineStart.x
      const B = point.y - lineStart.y
      const C = lineEnd.x - lineStart.x
      const D = lineEnd.y - lineStart.y

      const dot = A * C + B * D
      const lenSq = C * C + D * D
      let param = -1
      if (lenSq !== 0) {
        param = dot / lenSq
      }

      let xx, yy

      if (param < 0) {
        xx = lineStart.x
        yy = lineStart.y
      } else if (param > 1) {
        xx = lineEnd.x
        yy = lineEnd.y
      } else {
        xx = lineStart.x + param * C
        yy = lineStart.y + param * D
      }

      const dx = point.x - xx
      const dy = point.y - yy
      return Math.sqrt(dx * dx + dy * dy)
    }

    const createDoorAtPosition = (pos) => {
      const doorWidth = doorStandardSize.width
      let doorHeight = doorStandardSize.height
      
      // Find the nearest wall to orient the door
      const nearestWall = findNearestWall(pos)
      
      let doorStart, doorEnd
      
      if (nearestWall) {
        // Limit door height to not exceed wall height
        if (nearestWall.height && nearestWall.height < doorHeight) {
          doorHeight = nearestWall.height
        }
        
        // Calculate wall direction
        const wallDx = nearestWall.end.x - nearestWall.start.x
        const wallDy = nearestWall.end.y - nearestWall.start.y
        const wallLength = Math.sqrt(wallDx * wallDx + wallDy * wallDy)
        
        if (wallLength > 0) {
          // Normalize wall direction
          const wallDirX = wallDx / wallLength
          const wallDirY = wallDy / wallLength
          
          // Create door flush with wall (parallel to wall)
          // Calculate door position along the wall
          const t = Math.max(0, Math.min(1, 
            ((pos.x - nearestWall.start.x) * wallDirX + (pos.y - nearestWall.start.y) * wallDirY) / wallLength
          ))
          
          const wallPoint = {
            x: nearestWall.start.x + t * wallDx,
            y: nearestWall.start.y + t * wallDy
          }
          
          // Create door parallel to wall (flush with wall)
          doorStart = {
            x: wallPoint.x - (doorWidth / 2) * wallDirX,
            y: wallPoint.y - (doorWidth / 2) * wallDirY
          }
          doorEnd = {
            x: wallPoint.x + (doorWidth / 2) * wallDirX,
            y: wallPoint.y + (doorWidth / 2) * wallDirY
          }
        } else {
          // Fallback for zero-length wall: horizontal door
          doorStart = { x: pos.x - doorWidth / 2, y: pos.y }
          doorEnd = { x: pos.x + doorWidth / 2, y: pos.y }
        }
      } else {
        // No wall nearby: horizontal door (start/end are the door's two jambs)
        doorStart = { x: pos.x - doorWidth / 2, y: pos.y }
        doorEnd = { x: pos.x + doorWidth / 2, y: pos.y }
      }
      
      const newDoor = {
        id: Date.now() + Math.random(),
        start: doorStart,
        end: doorEnd,
        type: 'door',
        height: doorHeight,
        wallId: nearestWall ? nearestWall.id : undefined,
        created: new Date()
      }

      const updatedData = { ...props.floorPlanData }
      if (!updatedData.doors) updatedData.doors = []
      updatedData.doors.push(newDoor)
      // The wall itself is left intact: the 3D viewer carves the opening with CSG.

      emit('update-plan', updatedData)
      redraw()
    }

    const createWindowAtPosition = (pos) => {
      // Use preselected model name and preset
      const modelName = props.selectedWindowModelName || 'Default (Box)'
      const preset = getWindowPresetForModel(modelName)
      const winLength = preset.length
      const sill = preset.sill
      const height = preset.height

      // Find nearest wall to orient window along it
      const nearestWall = findNearestWall(pos)
      let startPt, endPt
      if (nearestWall) {
        const wallDx = nearestWall.end.x - nearestWall.start.x
        const wallDy = nearestWall.end.y - nearestWall.start.y
        const wallLen = Math.max(1, Math.hypot(wallDx, wallDy))
        const ux = wallDx / wallLen
        const uy = wallDy / wallLen
        // project pos onto wall to find center
        const vx = pos.x - nearestWall.start.x
        const vy = pos.y - nearestWall.start.y
        const t = Math.max(0, Math.min(wallLen, vx * ux + vy * uy))
        const cx = nearestWall.start.x + ux * t
        const cy = nearestWall.start.y + uy * t
        const half = winLength / 2
        startPt = { x: cx - ux * half, y: cy - uy * half }
        endPt = { x: cx + ux * half, y: cy + uy * half }
      } else {
        // Place horizontally by default
        const half = winLength / 2
        startPt = { x: pos.x - half, y: pos.y }
        endPt = { x: pos.x + half, y: pos.y }
      }

      const newWindow = {
        id: Date.now() + Math.random(),
        start: startPt,
        end: endPt,
        type: 'window',
        height,
        sill,
        modelName,
        wallId: nearestWall ? nearestWall.id : undefined,
        created: new Date()
      }

      const updatedData = { ...props.floorPlanData }
      if (!updatedData.windows) updatedData.windows = []
      updatedData.windows.push(newWindow)

      emit('update-plan', updatedData)
      redraw()
    }

    const createObject = async (start, end) => {
      const newObject = {
        id: Date.now() + Math.random(),
        start: { ...start },
        end: { ...end },
        type: props.currentTool,
        created: new Date()
      }

      const updatedData = { ...props.floorPlanData }

      switch (props.currentTool) {
        case 'wall':
          if (!updatedData.walls) updatedData.walls = []
          updatedData.walls.push({
            ...newObject,
            height: 120,
            thickness: 5
          })
          break
        case 'door':
          if (!updatedData.doors) updatedData.doors = []
          updatedData.doors.push(newObject)
          break
        case 'window':
          // Use preselected model name from parent (chosen before drawing)
          if (!updatedData.windows) updatedData.windows = []
          const modelName = props.selectedWindowModelName || 'Default (Box)'
          const preset = getWindowPresetForModel(modelName)
          const length = preset.length
          const height = preset.height
          const dx = end.x - start.x
          const dy = end.y - start.y
          const len = Math.max(1, Math.hypot(dx, dy))
          const ux = dx / len
          const uy = dy / len
          const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
          const half = length / 2
          const adjustedStart = { x: mid.x - ux * half, y: mid.y - uy * half }
          const adjustedEnd = { x: mid.x + ux * half, y: mid.y + uy * half }
          updatedData.windows.push({
            ...newObject,
            start: adjustedStart,
            end: adjustedEnd,
            height,
            sill: preset.sill,
            modelName
          })
          break
        case 'room':
          if (!updatedData.rooms) updatedData.rooms = []
          // For rooms, we might want to create a polygon
          updatedData.rooms.push({
            ...newObject,
            points: [start, end, { x: end.x, y: start.y }, { x: start.x, y: end.y }]
          })
          break
      }

      emit('update-plan', updatedData)
      redraw()
    }

    const getWindowPresetForModel = (modelName) => {
      // Basic presets; can be extended or loaded from index.json later
      switch (modelName) {
        case 'Glass Window':
          // Wide glass pane
          return { length: 120, height: 90, sill: 40 }
        case 'Window':
          // Standard casement
          return { length: 64, height: 80, sill: 40 }
        case 'Window (Alt)':
          // Narrow variant
          return { length: 50, height: 100, sill: 40 }
        default:
          return { length: 80, height: 90, sill: 40 }
      }
    }

    // Drawing and rendering
    const redraw = () => {
      if (!ctx.value) return

      const canvas = ctx.value.canvas
      ctx.value.clearRect(0, 0, canvas.width, canvas.height)

      // Apply zoom and pan
      ctx.value.save()
      ctx.value.translate(panOffset.value.x, panOffset.value.y)
      ctx.value.scale(zoom.value, zoom.value)

      drawGrid()
      drawObjects()

      // Draw door preview
      if (isDoorPreview.value && props.currentTool === 'door') {
        ctx.value.save()
        
        // Find nearest wall for orientation
        const nearestWall = findNearestWall(doorPreviewPos.value)
        let previewStart, previewEnd
        
        if (nearestWall) {
          // Calculate wall direction and orient door flush with it (parallel)
          const wallDx = nearestWall.end.x - nearestWall.start.x
          const wallDy = nearestWall.end.y - nearestWall.start.y
          const wallLength = Math.sqrt(wallDx * wallDx + wallDy * wallDy)
          
          if (wallLength > 0) {
            const wallDirX = wallDx / wallLength
            const wallDirY = wallDy / wallLength
            
            // Limit preview height to wall height
            let previewHeight = doorStandardSize.height
            if (nearestWall.height && nearestWall.height < previewHeight) {
              previewHeight = nearestWall.height
            }
            
            const t = Math.max(0, Math.min(1, 
              ((doorPreviewPos.value.x - nearestWall.start.x) * wallDirX + (doorPreviewPos.value.y - nearestWall.start.y) * wallDirY) / wallLength
            ))
            
            const wallPoint = {
              x: nearestWall.start.x + t * wallDx,
              y: nearestWall.start.y + t * wallDy
            }
            
            previewStart = {
              x: wallPoint.x - (doorStandardSize.width / 2) * wallDirX,
              y: wallPoint.y - (doorStandardSize.width / 2) * wallDirY
            }
            previewEnd = {
              x: wallPoint.x + (doorStandardSize.width / 2) * wallDirX,
              y: wallPoint.y + (doorStandardSize.width / 2) * wallDirY
            }
          } else {
            previewStart = { x: doorPreviewPos.value.x - doorStandardSize.width / 2, y: doorPreviewPos.value.y }
            previewEnd = { x: doorPreviewPos.value.x + doorStandardSize.width / 2, y: doorPreviewPos.value.y }
          }
        } else {
          previewStart = { x: doorPreviewPos.value.x - doorStandardSize.width / 2, y: doorPreviewPos.value.y }
          previewEnd = { x: doorPreviewPos.value.x + doorStandardSize.width / 2, y: doorPreviewPos.value.y }
        }
        
        // Draw door preview symbol
        const previewDoor = {
          start: previewStart,
          end: previewEnd,
          type: 'door'
        }
        
        // Draw with dashed lines for preview
        ctx.value.setLineDash([5, 5])
        drawDoorSymbol(previewDoor)
        ctx.value.setLineDash([])
        
        ctx.value.restore()
      }

      // Draw window preview
      if (isWindowPreview.value && props.currentTool === 'window') {
        ctx.value.save()

        const modelName = props.selectedWindowModelName || 'Default (Box)'
        const preset = getWindowPresetForModel(modelName)
        const winLength = preset.length

        const nearestWall = findNearestWall(windowPreviewPos.value)
        let startP, endP
        if (nearestWall) {
          const wallDx = nearestWall.end.x - nearestWall.start.x
          const wallDy = nearestWall.end.y - nearestWall.start.y
          const wallLen = Math.max(1, Math.hypot(wallDx, wallDy))
          const ux = wallDx / wallLen
          const uy = wallDy / wallLen
          const vx = windowPreviewPos.value.x - nearestWall.start.x
          const vy = windowPreviewPos.value.y - nearestWall.start.y
          const t = Math.max(0, Math.min(wallLen, vx * ux + vy * uy))
          const cx = nearestWall.start.x + ux * t
          const cy = nearestWall.start.y + uy * t
          const half = winLength / 2
          startP = { x: cx - ux * half, y: cy - uy * half }
          endP = { x: cx + ux * half, y: cy + uy * half }
        } else {
          const half = winLength / 2
          startP = { x: windowPreviewPos.value.x - half, y: windowPreviewPos.value.y }
          endP = { x: windowPreviewPos.value.x + half, y: windowPreviewPos.value.y }
        }

        ctx.value.setLineDash([5, 5])
        drawLine(startP, endP)
        drawWindowLines(startP, endP)
        ctx.value.setLineDash([])
        ctx.value.restore()
      }

      // Draw marquee overlay
      if (isMarqueeSelecting.value) {
        ctx.value.save()
        const x1 = Math.min(marqueeStart.value.x, marqueeCurrent.value.x)
        const y1 = Math.min(marqueeStart.value.y, marqueeCurrent.value.y)
        const w = Math.abs(marqueeCurrent.value.x - marqueeStart.value.x)
        const h = Math.abs(marqueeCurrent.value.y - marqueeStart.value.y)
        ctx.value.strokeStyle = '#4dabf7'
        ctx.value.fillStyle = 'rgba(77,171,247,0.12)'
        ctx.value.setLineDash([6, 4])
        ctx.value.strokeRect(x1, y1, w, h)
        ctx.value.setLineDash([])
        ctx.value.fillRect(x1, y1, w, h)
        ctx.value.restore()
      }

      ctx.value.restore()
    }

    const drawGrid = () => {
      if (!showGrid.value || !ctx.value) return

      const canvas = ctx.value.canvas
      const adjustedGridSize = gridSize.value * zoom.value

      ctx.value.strokeStyle = '#e0e0e0'
      ctx.value.lineWidth = 0.5

      // Vertical lines
      for (let x = 0; x < canvas.width / zoom.value; x += gridSize.value) {
        ctx.value.beginPath()
        ctx.value.moveTo(x, 0)
        ctx.value.lineTo(x, canvas.height / zoom.value)
        ctx.value.stroke()
      }

      // Horizontal lines
      for (let y = 0; y < canvas.height / zoom.value; y += gridSize.value) {
        ctx.value.beginPath()
        ctx.value.moveTo(0, y)
        ctx.value.lineTo(canvas.width / zoom.value, y)
        ctx.value.stroke()
      }
    }

    const drawObjects = () => {
      if (!ctx.value) return

      // Draw walls
      ctx.value.strokeStyle = '#333'
      ctx.value.lineWidth = 4
      props.floorPlanData.walls?.forEach(wall => {
        drawLine(wall.start, wall.end)
      })

      // Draw doors
      ctx.value.strokeStyle = '#8B4513'
      ctx.value.lineWidth = 2
      props.floorPlanData.doors?.forEach(door => {
        drawDoorSymbol(door)
      })

      // Draw windows
      ctx.value.strokeStyle = '#4169E1'
      ctx.value.lineWidth = 3
      props.floorPlanData.windows?.forEach(window => {
        drawLine(window.start, window.end)
        // Add window parallel lines
        drawWindowLines(window.start, window.end)
      })

      // Draw rooms
      ctx.value.fillStyle = 'rgba(102, 126, 234, 0.1)'
      ctx.value.strokeStyle = '#667eea'
      ctx.value.lineWidth = 2
      props.floorPlanData.rooms?.forEach(room => {
        if (room.points) {
          drawPolygon(room.points)
          
          // Draw room label
          if (room.name && room.position) {
            drawRoomLabel(room.name, room.position, room.dimensions)
          }
        }
      })

      // Draw furniture
      ctx.value.fillStyle = 'rgba(255, 107, 107, 0.2)'
      ctx.value.strokeStyle = '#ff6b6b'
      ctx.value.lineWidth = 2
      props.floorPlanData.furniture?.forEach(furniture => {
        if (furniture.position && furniture.size) {
          drawFurniture(furniture)
        }
      })

      // Draw selection highlight
      if (selectedObjects.value && selectedObjects.value.length > 0) {
        selectedObjects.value.forEach(obj => drawSelectionHighlight(obj))
        // Draw group bounds and scale handle
        const bounds = getSelectionBounds()
        if (bounds) {
          drawSelectionBounds(bounds)
        }
      } else if (selectedObject.value) {
        drawSelectionHighlight(selectedObject.value)
      }
    }

    const drawLine = (start, end) => {
      ctx.value.beginPath()
      ctx.value.moveTo(start.x, start.y)
      ctx.value.lineTo(end.x, end.y)
      ctx.value.stroke()
    }

    const drawDoorSymbol = (door) => {
      const doorWidth = Math.abs(door.end.x - door.start.x)
      const doorHeight = Math.abs(door.end.y - door.start.y)
      const doorCenter = {
        x: (door.start.x + door.end.x) / 2,
        y: (door.start.y + door.end.y) / 2
      }
      
      // Calculate door direction (along the wall)
      const doorDx = door.end.x - door.start.x
      const doorDy = door.end.y - door.start.y
      const doorLength = Math.sqrt(doorDx * doorDx + doorDy * doorDy)
      
      if (doorLength === 0) return
      
      const doorDirX = doorDx / doorLength
      const doorDirY = doorDy / doorLength
      const perpX = -doorDirY
      const perpY = doorDirX
      
      // Custom 2D door symbol:
      // - Thick base bar along wall direction (one side of the wall)
      // - Thin hinge post perpendicular to the wall at the hinge
      // - Dashed 90° swing arc centered at the hinge

      // Hinge at start point; the line direction controls orientation
      const hinge = { x: door.start.x, y: door.start.y }
      const along = { x: doorDirX, y: doorDirY }
      const perp = { x: perpX, y: perpY }

      // Door leaf width equals line length (common 2D symbol abstraction)
      const leafWidth = doorLength
      const baseThickness = 12

      // End point along the wall from hinge
      const alongEnd = {
        x: hinge.x + along.x * leafWidth,
        y: hinge.y + along.y * leafWidth
      }

      // Draw thick base bar on the -perp side
      const baseA = { x: hinge.x - perp.x * baseThickness, y: hinge.y - perp.y * baseThickness }
      const baseB = { x: alongEnd.x - perp.x * baseThickness, y: alongEnd.y - perp.y * baseThickness }
      const baseC = { x: alongEnd.x, y: alongEnd.y }
      const baseD = { x: hinge.x, y: hinge.y }
      ctx.value.fillStyle = '#000000'
      ctx.value.beginPath()
      ctx.value.moveTo(baseA.x, baseA.y)
      ctx.value.lineTo(baseB.x, baseB.y)
      ctx.value.lineTo(baseC.x, baseC.y)
      ctx.value.lineTo(baseD.x, baseD.y)
      ctx.value.closePath()
      ctx.value.fill()

      // Draw thin hinge post upward along +perp
      ctx.value.strokeStyle = '#000000'
      ctx.value.lineWidth = 2
      const postTop = { x: hinge.x + perp.x * leafWidth, y: hinge.y + perp.y * leafWidth }
      ctx.value.beginPath()
      ctx.value.moveTo(hinge.x, hinge.y)
      ctx.value.lineTo(postTop.x, postTop.y)
      ctx.value.stroke()

      // Dashed quarter-circle swing arc from closed (along wall) to open (+perp)
      const startAngle = Math.atan2(along.y, along.x)
      const endAngle = startAngle + Math.PI / 2
      ctx.value.setLineDash([6, 6])
      ctx.value.lineWidth = 2
      ctx.value.beginPath()
      ctx.value.arc(hinge.x, hinge.y, leafWidth, startAngle, endAngle, false)
      ctx.value.stroke()
      ctx.value.setLineDash([])
    }

    const drawDoorArc = (start, end) => {
      const doorWidth = Math.abs(end.x - start.x)
      const doorHeight = Math.abs(end.y - start.y)
      const radius = Math.min(doorWidth, doorHeight) * 0.8
      
      ctx.value.beginPath()
      // Draw arc from start point showing door swing
      ctx.value.arc(start.x, start.y, radius, 0, Math.PI / 2)
      ctx.value.stroke()
    }

    const drawWindowLines = (start, end) => {
      const dx = end.x - start.x
      const dy = end.y - start.y
      const length = Math.sqrt(dx * dx + dy * dy)
      const normalX = -dy / length * 2
      const normalY = dx / length * 2

      ctx.value.beginPath()
      ctx.value.moveTo(start.x + normalX, start.y + normalY)
      ctx.value.lineTo(end.x + normalX, end.y + normalY)
      ctx.value.moveTo(start.x - normalX, start.y - normalY)
      ctx.value.lineTo(end.x - normalX, end.y - normalY)
      ctx.value.stroke()
    }

    const drawPolygon = (points) => {
      if (points.length < 3) return

      ctx.value.beginPath()
      ctx.value.moveTo(points[0].x, points[0].y)
      for (let i = 1; i < points.length; i++) {
        ctx.value.lineTo(points[i].x, points[i].y)
      }
      ctx.value.closePath()
      ctx.value.fill()
      ctx.value.stroke()
    }

    const drawRoomLabel = (name, position, dimensions) => {
      const centerX = position.x + (dimensions?.width || 40) / 2
      const centerY = position.y + (dimensions?.height || 40) / 2

      ctx.value.save()
      ctx.value.fillStyle = '#495057'
      ctx.value.font = '14px Arial'
      ctx.value.textAlign = 'center'
      ctx.value.textBaseline = 'middle'
      
      // Draw background for text
      const textWidth = ctx.value.measureText(name).width
      ctx.value.fillStyle = 'rgba(255, 255, 255, 0.8)'
      ctx.value.fillRect(centerX - textWidth/2 - 4, centerY - 8, textWidth + 8, 16)
      
      // Draw text
      ctx.value.fillStyle = '#495057'
      ctx.value.fillText(name, centerX, centerY)
      ctx.value.restore()
    }

    const drawFurniture = (furniture) => {
      const { position, size, type } = furniture
      const x = position.x
      const y = position.y
      const width = size.x
      const height = size.y

      // Draw furniture rectangle
      ctx.value.fillRect(x, y, width, height)
      ctx.value.strokeRect(x, y, width, height)

      // Draw furniture-specific details based on type
      ctx.value.save()
      ctx.value.strokeStyle = '#d63384'
      ctx.value.lineWidth = 1

      switch (type) {
        case 'Table': // Table
          // Draw table surface lines
          ctx.value.beginPath()
          ctx.value.moveTo(x + width * 0.2, y + height * 0.2)
          ctx.value.lineTo(x + width * 0.8, y + height * 0.2)
          ctx.value.lineTo(x + width * 0.8, y + height * 0.8)
          ctx.value.lineTo(x + width * 0.2, y + height * 0.8)
          ctx.value.closePath()
          ctx.value.stroke()
          break

        case 'Bed': // Bed
          // Draw pillow area
          ctx.value.strokeRect(x + 5, y + 5, width - 10, height * 0.3)
          // Draw bed lines
          ctx.value.beginPath()
          ctx.value.moveTo(x + 5, y + height * 0.4)
          ctx.value.lineTo(x + width - 5, y + height * 0.4)
          ctx.value.stroke()
          break

        case 'Sofa': // Sofa
          // Draw armrests
          ctx.value.strokeRect(x, y, width * 0.15, height)
          ctx.value.strokeRect(x + width * 0.85, y, width * 0.15, height)
          break

        case 'Chair': // Chair
          // Draw chair back
          ctx.value.strokeRect(x + width * 0.1, y, width * 0.8, height * 0.2)
          break

        case 'Wardrobe': // Wardrobe
          // Draw door lines
          ctx.value.beginPath()
          ctx.value.moveTo(x + width / 2, y)
          ctx.value.lineTo(x + width / 2, y + height)
          ctx.value.stroke()
          // Draw handles
          ctx.value.fillStyle = '#d63384'
          ctx.value.fillRect(x + width * 0.3, y + height * 0.5, 2, height * 0.1)
          ctx.value.fillRect(x + width * 0.7, y + height * 0.5, 2, height * 0.1)
          break
      }

      ctx.value.restore()

      // Draw furniture label
      const centerX = x + width / 2
      const centerY = y + height / 2
      
      ctx.value.save()
      ctx.value.fillStyle = 'rgba(255, 255, 255, 0.9)'
      ctx.value.font = '10px Arial'
      ctx.value.textAlign = 'center'
      ctx.value.textBaseline = 'middle'
      
      const textWidth = ctx.value.measureText(type).width
      ctx.value.fillRect(centerX - textWidth/2 - 2, centerY - 6, textWidth + 4, 12)
      
      ctx.value.fillStyle = '#495057'
      ctx.value.fillText(type, centerX, centerY)
      ctx.value.restore()
    }

    const drawSelectionHighlight = (object) => {
      ctx.value.save()
      
      // Set up highlight style
      ctx.value.strokeStyle = '#007bff'
      ctx.value.lineWidth = 3
      ctx.value.setLineDash([8, 4])
      
      // Add glow effect
      ctx.value.shadowColor = '#007bff'
      ctx.value.shadowBlur = 10
      
      if (object.objectType === 'rooms' && object.points) {
        // Highlight room
        drawPolygonHighlight(object.points)
      } else if (object.objectType === 'furniture' && object.position && object.size) {
        // Highlight furniture
        drawRectangleHighlight(object.position, object.size)
      } else if ((object.objectType === 'walls' || object.objectType === 'doors' || object.objectType === 'windows') && object.start && object.end) {
        drawLineHighlight(object.start, object.end)
      }
      
      ctx.value.restore()
    }

    const drawPolygonHighlight = (points) => {
      if (points.length < 3) return

      ctx.value.beginPath()
      ctx.value.moveTo(points[0].x, points[0].y)
      for (let i = 1; i < points.length; i++) {
        ctx.value.lineTo(points[i].x, points[i].y)
      }
      ctx.value.closePath()
      ctx.value.stroke()
      
      // Draw corner handles
      points.forEach(point => {
        drawCornerHandle(point)
      })
    }

    const drawRectangleHighlight = (position, size) => {
      const x = position.x
      const y = position.y
      const width = size.x
      const height = size.y
      
      ctx.value.strokeRect(x, y, width, height)
      
      // Draw corner handles
      drawCornerHandle({ x: x, y: y })
      drawCornerHandle({ x: x + width, y: y })
      drawCornerHandle({ x: x + width, y: y + height })
      drawCornerHandle({ x: x, y: y + height })
    }

    const drawLineHighlight = (start, end) => {
      ctx.value.save()
      ctx.value.strokeStyle = '#007bff'
      ctx.value.lineWidth = 3
      ctx.value.setLineDash([8, 4])
      drawLine(start, end)
      ctx.value.setLineDash([])
      // Endpoint handles
      drawCornerHandle(start)
      drawCornerHandle(end)
      ctx.value.restore()
    }

    const drawCornerHandle = (point) => {
      ctx.value.save()
      ctx.value.fillStyle = '#007bff'
      ctx.value.strokeStyle = 'white'
      ctx.value.lineWidth = 2
      ctx.value.setLineDash([])
      ctx.value.shadowBlur = 0
      
      ctx.value.fillRect(point.x - 4, point.y - 4, 8, 8)
      ctx.value.strokeRect(point.x - 4, point.y - 4, 8, 8)
      
      ctx.value.restore()
    }

    const drawPreview = () => {
      if (!isDrawing.value || !ctx.value) return

      ctx.value.save()
      ctx.value.translate(panOffset.value.x, panOffset.value.y)
      ctx.value.scale(zoom.value, zoom.value)

      ctx.value.strokeStyle = '#ff6b6b'
      ctx.value.lineWidth = 2
      ctx.value.setLineDash([5, 5])

      switch (props.currentTool) {
        case 'wall':
        case 'door':
        case 'window':
          drawLine(startPoint.value, currentPoint.value)
          break
        case 'room':
          const points = [
            startPoint.value,
            currentPoint.value,
            { x: currentPoint.value.x, y: startPoint.value.y },
            { x: startPoint.value.x, y: currentPoint.value.y }
          ]
          drawPolygon(points)
          break
      }

      ctx.value.setLineDash([])
      ctx.value.restore()
    }

    const drawSelectionBounds = (bounds) => {
      ctx.value.save()
      ctx.value.strokeStyle = '#3bc9db'
      ctx.value.setLineDash([6, 4])
      ctx.value.lineWidth = 1
      ctx.value.strokeRect(bounds.x, bounds.y, bounds.width, bounds.height)
      ctx.value.setLineDash([])

      // Draw a scale handle at bottom-right corner
      const handleSize = 10
      const hx = bounds.x + bounds.width
      const hy = bounds.y + bounds.height
      ctx.value.fillStyle = '#3bc9db'
      ctx.value.fillRect(hx - handleSize, hy - handleSize, handleSize, handleSize)
      ctx.value.strokeStyle = '#fff'
      ctx.value.strokeRect(hx - handleSize, hy - handleSize, handleSize, handleSize)
      ctx.value.restore()
    }

    // Zoom and pan controls
    const zoomIn = () => {
      zoom.value = Math.min(zoom.value * 1.2, 5)
      redraw()
    }

    const zoomOut = () => {
      zoom.value = Math.max(zoom.value / 1.2, 0.1)
      redraw()
    }

    const resetZoom = () => {
      zoom.value = 1
      panOffset.value = { x: 0, y: 0 }
      redraw()
    }

    // Drag and Drop handlers
    const handleDragOver = (event) => {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
      
      // Visual feedback for drop zone
      const canvas = event.currentTarget
      canvas.style.border = '2px dashed #667eea'
      canvas.style.backgroundColor = 'rgba(102, 126, 234, 0.05)'
    }

    const handleDrop = (event) => {
      event.preventDefault()
      
      // Remove visual feedback
      const canvas = event.currentTarget
      canvas.style.border = ''
      canvas.style.backgroundColor = ''
      
      try {
        const shapeData = JSON.parse(event.dataTransfer.getData('application/json'))
        const dropPos = getMousePos(event)
        
        createShapeObject(dropPos, shapeData)
        statusMessage.value = `${shapeData.name} added`
      } catch (error) {
        console.error('Error handling drop:', error)
        statusMessage.value = 'Error adding shape'
      }
    }

    const createShapeObject = (position, shapeData) => {
      const updatedData = { ...props.floorPlanData }

      if (shapeData.type === 'room') {
        if (!updatedData.rooms) updatedData.rooms = []
        if (!updatedData.walls) updatedData.walls = []
        
        // Calculate points based on position and shape dimensions
        const points = shapeData.points.map(point => ({
          x: position.x + point.x,
          y: position.y + point.y
        }))

        const roomId = Date.now() + Math.random()
        
        const newRoom = {
          id: roomId,
          type: 'room',
          shapeType: shapeData.id,
          name: shapeData.name,
          points: points,
          position: position,
          originalPoints: shapeData.points, // Store original relative points
          dimensions: shapeData.dimensions,
          created: new Date()
        }

        updatedData.rooms.push(newRoom)

        // Create walls around the room perimeter
        createRoomWalls(points, updatedData.walls, roomId)
      } else if (shapeData.type === 'furniture') {
        if (!updatedData.furniture) updatedData.furniture = []

        const newFurniture = {
          id: Date.now() + Math.random(),
          type: shapeData.name,
          shapeType: shapeData.id,
          position: position,
          size: {
            x: shapeData.dimensions.width,
            y: shapeData.dimensions.height,
            z: shapeData.dimensions.depth || 50
          },
          created: new Date()
        }

        updatedData.furniture.push(newFurniture)
      }

      emit('update-plan', updatedData)
      redraw()
    }

    // Room perimeter edges that become walls (very short edges are skipped)
    const getRoomWallSegments = (points) => {
      if (!points || points.length < 3) return []
      const segments = []
      for (let i = 0; i < points.length; i++) {
        const start = points[i]
        const end = points[(i + 1) % points.length]
        if (Math.hypot(end.x - start.x, end.y - start.y) > 10) segments.push({ start, end })
      }
      return segments
    }

    // Helper function to create walls around room perimeter
    const createRoomWalls = (points, wallsArray, roomId) => {
      const wallHeight = 120
      const wallThickness = 8

      getRoomWallSegments(points).forEach((segment, i) => {
        wallsArray.push({
          id: Date.now() + Math.random() + i,
          start: { ...segment.start },
          end: { ...segment.end },
          type: 'wall',
          height: wallHeight,
          thickness: wallThickness,
          roomId: roomId, // Link wall to its room
          created: new Date()
        })
      })
    }

    // Object detection and manipulation functions
    const getObjectAtPosition = (pos) => {
      // Check doors first (rectangular targets)
      if (props.floorPlanData.doors) {
        for (const door of props.floorPlanData.doors) {
          if (isPointNearSegment(pos, door.start, door.end, HIT_TOLERANCE)) {
            return { ...cloneData(door), objectType: 'doors', type: 'door' }
          }
        }
      }

      // Check windows next (thin targets)
      if (props.floorPlanData.windows) {
        for (const wnd of props.floorPlanData.windows) {
          if (isPointNearSegment(pos, wnd.start, wnd.end, HIT_TOLERANCE)) {
            return { ...cloneData(wnd), objectType: 'windows', type: 'window' }
          }
        }
      }

      // Check walls
      if (props.floorPlanData.walls) {
        for (const wall of props.floorPlanData.walls) {
          // Skip walls that belong to a room; they should be edited via room corners
          if (wall.roomId) continue
          if (isPointNearSegment(pos, wall.start, wall.end, HIT_TOLERANCE)) {
            return { ...cloneData(wall), objectType: 'walls', type: 'wall' }
          }
        }
      }

      // Check furniture
      if (props.floorPlanData.furniture) {
        for (const furniture of props.floorPlanData.furniture) {
          if (isPointInFurniture(pos, furniture)) {
            return { ...cloneData(furniture), objectType: 'furniture' }
          }
        }
      }

      // Check rooms last so edges don't block thin elements
      if (props.floorPlanData.rooms) {
        for (const room of props.floorPlanData.rooms) {
          if (isPointInRoom(pos, room)) {
            return { ...cloneData(room), objectType: 'rooms' }
          }
        }
      }

      return null
    }

    const getSelectionBounds = () => {
      if (!selectedObjects.value || selectedObjects.value.length === 0) return null
      let bounds = null
      selectedObjects.value.forEach(obj => {
        const b = (function getB(o){
          if (o.start && o.end) {
            const x1 = Math.min(o.start.x, o.end.x)
            const y1 = Math.min(o.start.y, o.end.y)
            const x2 = Math.max(o.start.x, o.end.x)
            const y2 = Math.max(o.start.y, o.end.y)
            return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 }
          }
          if (o.position && o.size) {
            return { x: o.position.x, y: o.position.y, width: o.size.x, height: o.size.y }
          }
          if (Array.isArray(o.points)) {
            const xs = o.points.map(p => p.x)
            const ys = o.points.map(p => p.y)
            const x1 = Math.min(...xs)
            const y1 = Math.min(...ys)
            const x2 = Math.max(...xs)
            const y2 = Math.max(...ys)
            return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 }
          }
          return null
        })(obj)
        if (!b) return
        if (!bounds) bounds = { ...b }
        else {
          const x1 = Math.min(bounds.x, b.x)
          const y1 = Math.min(bounds.y, b.y)
          const x2 = Math.max(bounds.x + bounds.width, b.x + b.width)
          const y2 = Math.max(bounds.y + bounds.height, b.y + b.height)
          bounds = { x: x1, y: y1, width: x2 - x1, height: y2 - y1 }
        }
      })
      return bounds
    }

    const scaleObjectFromCenter = (orig, center, scale) => {
      const obj = JSON.parse(JSON.stringify(orig))
      // Lines: scale both endpoints around center
      if (obj.start && obj.end) {
        obj.start.x = center.x + (orig.start.x - center.x) * scale
        obj.start.y = center.y + (orig.start.y - center.y) * scale
        obj.end.x = center.x + (orig.end.x - center.x) * scale
        obj.end.y = center.y + (orig.end.y - center.y) * scale
        return obj
      }
      // Rooms: scale each point
      if (Array.isArray(obj.points)) {
        obj.points = orig.points.map(p => ({
          x: center.x + (p.x - center.x) * scale,
          y: center.y + (p.y - center.y) * scale
        }))
      }
      // Positioned items (rooms/furniture): scale position relative to center and adjust size if present
      if (obj.position) {
        obj.position.x = center.x + (orig.position.x - center.x) * scale
        obj.position.y = center.y + (orig.position.y - center.y) * scale
      }
      if (obj.size) {
        obj.size.x = Math.max(1, orig.size.x * scale)
        obj.size.y = Math.max(1, orig.size.y * scale)
      }
      return obj
    }

    const isPointInRoom = (point, room) => {
      if (!room.points || room.points.length < 3) return false

      // Use ray casting algorithm to check if point is inside polygon
      let inside = false
      const points = room.points
      
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const xi = points[i].x, yi = points[i].y
        const xj = points[j].x, yj = points[j].y
        
        if (((yi > point.y) !== (yj > point.y)) && 
            (point.x < (xj - xi) * (point.y - yi) / (yj - yi) + xi)) {
          inside = !inside
        }
      }
      
      return inside
    }

    const isPointInFurniture = (point, furniture) => {
      const { position, size } = furniture
      return (
        point.x >= position.x &&
        point.x <= position.x + size.x &&
        point.y >= position.y &&
        point.y <= position.y + size.y
      )
    }

    const isPointNearSegment = (p, a, b, maxDist) => {
      const ax = a.x, ay = a.y
      const bx = b.x, by = b.y
      const apx = p.x - ax
      const apy = p.y - ay
      const abx = bx - ax
      const aby = by - ay
      const abLen2 = abx * abx + aby * aby
      if (abLen2 === 0) return Math.hypot(apx, apy) <= maxDist
      let t = (apx * abx + apy * aby) / abLen2
      t = Math.max(0, Math.min(1, t))
      const cx = ax + t * abx
      const cy = ay + t * aby
      const dist = Math.hypot(p.x - cx, p.y - cy)
      return dist <= maxDist
    }

    const isPointNearPoint = (p, a, maxDist) => {
      return Math.hypot(p.x - a.x, p.y - a.y) <= maxDist
    }

    const getLineHandleAtPosition = (pos) => {
      const radius = HANDLE_RADIUS
      // doors
      if (props.floorPlanData.doors) {
        for (const door of props.floorPlanData.doors) {
          if (isPointNearPoint(pos, door.start, radius)) {
            return { object: { ...cloneData(door), objectType: 'doors', type: 'door' }, handle: 'start' }
          }
          if (isPointNearPoint(pos, door.end, radius)) {
            return { object: { ...cloneData(door), objectType: 'doors', type: 'door' }, handle: 'end' }
          }
        }
      }
      // windows
      if (props.floorPlanData.windows) {
        for (const wnd of props.floorPlanData.windows) {
          if (isPointNearPoint(pos, wnd.start, radius)) {
            return { object: { ...cloneData(wnd), objectType: 'windows', type: 'window' }, handle: 'start' }
          }
          if (isPointNearPoint(pos, wnd.end, radius)) {
            return { object: { ...cloneData(wnd), objectType: 'windows', type: 'window' }, handle: 'end' }
          }
        }
      }
      // walls
      if (props.floorPlanData.walls) {
        for (const wall of props.floorPlanData.walls) {
          if (wall.roomId) continue // do not allow independent resizing for room walls
          if (isPointNearPoint(pos, wall.start, radius)) {
            return { object: { ...cloneData(wall), objectType: 'walls', type: 'wall' }, handle: 'start' }
          }
          if (isPointNearPoint(pos, wall.end, radius)) {
            return { object: { ...cloneData(wall), objectType: 'walls', type: 'wall' }, handle: 'end' }
          }
        }
      }
      return null
    }

    const getRoomCornerHandleAtPosition = (pos) => {
      const radius = HANDLE_RADIUS
      if (props.floorPlanData.rooms) {
        for (const room of props.floorPlanData.rooms) {
          if (!Array.isArray(room.points)) continue
          for (let i = 0; i < room.points.length; i++) {
            if (isPointNearPoint(pos, room.points[i], radius)) {
              return { object: { ...cloneData(room), objectType: 'rooms' }, index: i }
            }
          }
        }
      }
      return null
    }

    const updateObjectInFloorPlan = (object) => {
      const updatedData = { ...props.floorPlanData }
      const objectType = object.objectType
      
      if (updatedData[objectType]) {
        const index = updatedData[objectType].findIndex(item => item.id === object.id)
        if (index !== -1) {
          const oldObject = updatedData[objectType][index]
          
          // Update the object in the data
          const next = { ...oldObject }
          if (object.position) next.position = { ...object.position }
          if (Array.isArray(object.points)) next.points = object.points.map(p => ({ x: p.x, y: p.y }))
          updatedData[objectType][index] = next
          
          // If it's a room, also update associated walls
          if (objectType === 'rooms' && object.points && updatedData.walls) {
            updateRoomWalls(object.id, object.points, updatedData.walls)
          }
          
          emit('update-plan', updatedData)
        }
      }
    }

    const updateLineObjectInFloorPlan = (object, objectType) => {
      const updatedData = { ...props.floorPlanData }
      if (updatedData[objectType]) {
        const index = updatedData[objectType].findIndex(item => item.id === object.id)
        if (index !== -1) {
          const oldObject = updatedData[objectType][index]
          updatedData[objectType][index] = {
            ...oldObject,
            start: { ...object.start },
            end: { ...object.end }
          }
          emit('update-plan', updatedData)
        }
      }
    }

    // Update walls associated with a moved/reshaped room.
    // Existing walls are updated in place (same IDs) so window wallIds and wall textures survive;
    // walls are only rebuilt when the number of edges changes.
    const updateRoomWalls = (roomId, newPoints, wallsArray) => {
      const segments = getRoomWallSegments(newPoints)
      const existing = wallsArray.filter(w => w.roomId === roomId)

      if (existing.length === segments.length) {
        existing.forEach((wall, i) => {
          const idx = wallsArray.indexOf(wall)
          wallsArray[idx] = { ...wall, start: { ...segments[i].start }, end: { ...segments[i].end } }
        })
        return
      }

      for (let i = wallsArray.length - 1; i >= 0; i--) {
        if (wallsArray[i].roomId === roomId) wallsArray.splice(i, 1)
      }
      createRoomWalls(newPoints, wallsArray, roomId)
    }

    // Window resize handler
    const handleResize = () => {
      nextTick(() => {
        initCanvas()
      })
    }

    // Watchers
    watch(() => props.floorPlanData, () => {
      redraw()
    }, { deep: true })

    watch(() => props.floorPlanData.backgroundImage, () => {
      loadBackgroundImage()
    })

    watch(showGrid, redraw)

    onMounted(() => {
      initCanvas()
      window.addEventListener('resize', handleResize)
    })

    onUnmounted(() => {
      window.removeEventListener('resize', handleResize)
      detachWindowDragListeners()
    })

    // Wall texture selector methods
    const closeWallTextureSelector = () => {
      showWallTextureSelector.value = false
      selectedWallForTexture.value = null
    }

    const applyWallTextures = (textureData) => {
      if (!selectedWallForTexture.value) return
      
      console.log('Applying textures:', textureData)
      
      // Update the wall with texture information
      const updatedData = { ...props.floorPlanData }
      const wallIndex = updatedData.walls.findIndex(w => w.id === textureData.wallId)
      
      if (wallIndex !== -1) {
        updatedData.walls[wallIndex] = {
          ...updatedData.walls[wallIndex],
          innerTexture: textureData.innerTexture,
          outerTexture: textureData.outerTexture
        }
        
        console.log('Updated wall:', updatedData.walls[wallIndex])
        
        emit('update-plan', updatedData)
        statusMessage.value = `Applied textures to wall`
        redraw()
      }
    }

    return {
      canvas,
      backgroundCanvas,
      canvasContainer,
      showGrid,
      snapToGrid,
      zoom,
      statusMessage,
      totalObjects,
      onCanvasMouseDown,
      onCanvasMouseMove,
      onCanvasMouseUp,
      onCanvasMouseLeave,
      onCanvasDoubleClick,
      zoomIn,
      zoomOut,
      resetZoom,
      handleDragOver,
      handleDrop,
      selectedObject,
      selectedObjects,
      isMovingObject,
      showWallTextureSelector,
      selectedWallForTexture,
      closeWallTextureSelector,
      applyWallTextures,
      isDoorPreview,
      doorPreviewPos,
      doorStandardSize
    }
  }
}
</script>

<style scoped>
.floor-plan-2d {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #f8f9fa;
}

.canvas-container {
  flex: 1;
  position: relative;
  overflow: hidden;
  background: white;
}

.canvas-container[data-tool="select"] {
  cursor: pointer;
}

.canvas-container[data-tool="select"].moving {
  cursor: grabbing;
}

.canvas-container[data-tool="wall"],
.canvas-container[data-tool="door"], 
.canvas-container[data-tool="window"],
.canvas-container[data-tool="room"] {
  cursor: crosshair;
}

.drawing-canvas, .background-canvas {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
}

.drawing-canvas {
  z-index: 2;
}

.background-canvas {
  z-index: 1;
}

.grid-overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 0;
}

.canvas-controls {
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
  gap: 0.25rem;
  font-size: 0.875rem;
  color: #495057;
  cursor: pointer;
}

.control-btn {
  padding: 0.25rem 0.5rem;
  border: 1px solid #dee2e6;
  background: white;
  border-radius: 4px;
  cursor: pointer;
  font-size: 0.875rem;
  transition: all 0.2s ease;
}

.control-btn:hover {
  background: #f8f9fa;
}

.zoom-level {
  font-size: 0.875rem;
  color: #6c757d;
  font-weight: 500;
}

.status-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.5rem 1rem;
  background: #e9ecef;
  font-size: 0.875rem;
  color: #495057;
  border-top: 1px solid #dee2e6;
}

.status-bar span {
  font-weight: 500;
}

@media (max-width: 768px) {
  .canvas-controls {
    flex-direction: column;
    align-items: stretch;
  }
  
  .control-group {
    justify-content: center;
  }
  
  .status-bar {
    flex-direction: column;
    gap: 0.25rem;
  }
}
</style>
