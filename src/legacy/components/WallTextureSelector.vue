<template>
  <div v-if="isVisible" class="wall-texture-selector-overlay" @click="closeModal">
    <div class="wall-texture-selector" @click.stop>
      <div class="modal-header">
        <h3>Select wall texture</h3>
        <button class="close-btn" @click="closeModal">×</button>
      </div>
      
      <!-- <div class="wall-info">
        <p>Selected wall: ID {{ selectedWall?.id }}</p>
      </div> -->

      <div class="texture-sections">
        <!-- Inner Wall Texture -->
        <div class="texture-section">
          <h4>Internal texture</h4>
          <div class="texture-grid">
            <div 
              v-for="texture in availableTextures" 
              :key="`inner-${texture.name}`"
              class="texture-item"
              :class="{ active: selectedInnerTexture === texture.name }"
              @click="selectInnerTexture(texture.name)"
            >
              <img :src="texture.path" :alt="texture.name" />
              <!-- <span>{{ texture.label }}</span> -->
            </div>
          </div>
        </div>

        <!-- Outer Wall Texture -->
        <div class="texture-section">
          <h4>External texture</h4>
          <div class="texture-grid">
            <div 
              v-for="texture in availableTextures" 
              :key="`outer-${texture.name}`"
              class="texture-item"
              :class="{ active: selectedOuterTexture === texture.name }"
              @click="selectOuterTexture(texture.name)"
            >
              <img :src="texture.path" :alt="texture.name" />
              <!-- <span>{{ texture.label }}</span> -->
            </div>
          </div>
        </div>
      </div>

      <div class="modal-actions">
        <button class="btn btn-cancel" @click="closeModal">cancel</button>
        <button class="btn btn-apply" @click="applyTextures">save changes</button>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, computed, watch } from 'vue'

export default {
  name: 'WallTextureSelector',
  props: {
    isVisible: {
      type: Boolean,
      default: false
    },
    selectedWall: {
      type: Object,
      default: null
    }
  },
  emits: ['close', 'apply-textures'],
  setup(props, { emit }) {
    const selectedInnerTexture = ref('texture1')
    const selectedOuterTexture = ref('texture1')

    // Available textures from the wallTextures directory
    const availableTextures = ref([
      {
        name: 'texture1',
        label: 'Red Brick',
        path: '/assets/textures/walls/texture1.jpg'
      },
      {
        name: 'texture2',
        label: 'Natural Stone',
        path: '/assets/textures/walls/texture2.png'
      },
      {
        name: 'texture3',
        label: 'Modern Concrete',
        path: '/assets/textures/walls/texture3.png'
      },
      {
        name: 'texture4',
        label: 'Classic Wood',
        path: '/assets/textures/walls/texture4.jpg'
      }
    ])

    // Initialize with existing wall textures if available
    watch(() => props.selectedWall, (newWall) => {
      if (newWall) {
        selectedInnerTexture.value = newWall.innerTexture || 'texture1'
        selectedOuterTexture.value = newWall.outerTexture || 'texture1'
      }
    }, { immediate: true })

    const selectInnerTexture = (textureName) => {
      selectedInnerTexture.value = textureName
    }

    const selectOuterTexture = (textureName) => {
      selectedOuterTexture.value = textureName
    }

    const closeModal = () => {
      emit('close')
    }

    const applyTextures = () => {
      if (props.selectedWall) {
        emit('apply-textures', {
          wallId: props.selectedWall.id,
          innerTexture: selectedInnerTexture.value,
          outerTexture: selectedOuterTexture.value
        })
      }
      closeModal()
    }

    return {
      selectedInnerTexture,
      selectedOuterTexture,
      availableTextures,
      selectInnerTexture,
      selectOuterTexture,
      closeModal,
      applyTextures
    }
  }
}
</script>

<style scoped>
.wall-texture-selector-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
  direction: ltr;
}

.wall-texture-selector {
  background: white;
  border-radius: 12px;
  padding: 24px;
  max-width: 800px;
  max-height: 90vh;
  overflow-y: auto;
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3);
  animation: modalSlideIn 0.3s ease-out;
}

@keyframes modalSlideIn {
  from {
    opacity: 0;
    transform: scale(0.9) translateY(-20px);
  }
  to {
    opacity: 1;
    transform: scale(1) translateY(0);
  }
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
  border-bottom: 2px solid #e9ecef;
  padding-bottom: 16px;
}

.modal-header h3 {
  margin: 0;
  color: #333;
  font-size: 24px;
  font-weight: 600;
}

.close-btn {
  background: none;
  border: none;
  font-size: 28px;
  cursor: pointer;
  color: #666;
  padding: 0;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  transition: all 0.2s ease;
}

.close-btn:hover {
  background: #f8f9fa;
  color: #333;
}

.wall-info {
  background: #f8f9fa;
  padding: 12px 16px;
  border-radius: 8px;
  margin-bottom: 24px;
  border-left: 4px solid #007bff;
}

.wall-info p {
  margin: 0;
  color: #495057;
  font-weight: 500;
}

.texture-sections {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 32px;
  margin-bottom: 24px;
}

.texture-section h4 {
  margin: 0 0 16px 0;
  color: #333;
  font-size: 18px;
  font-weight: 600;
  text-align: center;
  padding: 12px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  border-radius: 8px;
}

.texture-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.texture-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 12px;
  border: 2px solid #e9ecef;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  background: white;
}

.texture-item:hover {
  border-color: #007bff;
  box-shadow: 0 4px 12px rgba(0, 123, 255, 0.15);
  transform: translateY(-2px);
}

.texture-item.active {
  border-color: #007bff;
  background: #e7f3ff;
  box-shadow: 0 6px 16px rgba(0, 123, 255, 0.2);
}

.texture-item img {
  width: 80px;
  height: 80px;
  object-fit: cover;
  border-radius: 6px;
  margin-bottom: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.texture-item span {
  font-size: 14px;
  text-align: center;
  color: #495057;
  font-weight: 500;
}

.texture-item.active span {
  color: #007bff;
  font-weight: 600;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  border-top: 1px solid #e9ecef;
  padding-top: 20px;
}

.btn {
  padding: 12px 24px;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 16px;
  font-weight: 500;
  transition: all 0.2s ease;
}

.btn-cancel {
  background: #6c757d;
  color: white;
}

.btn-cancel:hover {
  background: #5a6268;
  transform: translateY(-1px);
}

.btn-apply {
  background: #007bff;
  color: white;
}

.btn-apply:hover {
  background: #0056b3;
  transform: translateY(-1px);
}

/* Responsive design */
@media (max-width: 768px) {
  .wall-texture-selector {
    margin: 20px;
    max-width: calc(100vw - 40px);
    padding: 20px;
  }

  .texture-sections {
    grid-template-columns: 1fr;
    gap: 24px;
  }

  .texture-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .modal-actions {
    flex-direction: column;
  }

  .btn {
    width: 100%;
  }
}
</style> 