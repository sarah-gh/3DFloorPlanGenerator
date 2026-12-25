<template>
  <div v-if="showTutorial" class="tutorial-overlay" @click="closeTutorial">
    <div class="tutorial-modal" @click.stop>
      <div class="tutorial-header">
        <h3>🎯 Quick Tutorial</h3>
        <button @click="closeTutorial" class="close-btn">✕</button>
      </div>
      
      <div class="tutorial-content">
        <div class="tutorial-step" v-for="(step, index) in tutorialSteps" :key="index">
          <div class="step-number">{{ index + 1 }}</div>
          <div class="step-content">
            <h4>{{ step.title }}</h4>
            <p>{{ step.description }}</p>
            <div class="step-tips" v-if="step.tips">
              <strong>💡 Tips:</strong>
              <ul>
                <li v-for="tip in step.tips" :key="tip">{{ tip }}</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
      
      <div class="tutorial-actions">
        <label class="dont-show-again">
          <input type="checkbox" v-model="dontShowAgain">
          Don't show this again
        </label>
        <button @click="loadSample" class="btn btn-primary">Try Sample Plan</button>
        <button @click="closeTutorial" class="btn btn-secondary">Got it!</button>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, onMounted } from 'vue'

export default {
  name: 'QuickTutorial',
  emits: ['load-sample', 'close'],
  setup(props, { emit }) {
    const showTutorial = ref(false)
    const dontShowAgain = ref(false)
    
    const tutorialSteps = ref([
      {
        title: '🔥 Advanced AI Floor Plan Processing',
        description: 'Multiple AI processing methods for professional-grade detection',
        tips: [
          'Click "📁 Upload Plan" to add floor plan image',
          'Choose Processing Method:',
          '1️⃣ Advanced AI (OpenCV.js) - Best Quality',
          '2️⃣ Standard AI (Browser) - Good Quality',
          '3️⃣ Manual Mode - Full Control',
          'Use "🔥 Smart AI" button for existing images'
        ]
      },
      {
        title: '✏️ Draw Your Floor Plan',
        description: 'Use the drawing tools to create walls, doors, windows, and rooms',
        tips: [
          'Start with "📐 Wall" tool to draw room boundaries',
          'Add "🚪 Door" and "🪟 Window" where needed',
          'Use "🏠 Room" tool to define floor areas',
          'Turn on grid and snap for precision'
        ]
      },
      {
        title: '🎯 Generate 3D Model',
        description: 'Click "Generate 3D" to convert your 2D plan to 3D visualization',
        tips: [
          'You need at least some walls to generate 3D',
          'The model updates automatically when you make changes',
          'Use mouse to navigate: drag to rotate, scroll to zoom'
        ]
      },
      {
        title: '🎨 Customize Materials',
        description: 'Use the material editor to change colors, textures, and appearance',
        tips: [
          'Click "🎨 Materials" to open the editor',
          'Separate controls for walls, floors, doors, windows',
          'Real-time preview shows changes instantly'
        ]
      },
      {
        title: '🛋️ Add Furniture',
        description: 'Place furniture and objects in your 3D space',
        tips: [
          'Click "🛋️ Add Furniture" to open the library',
          'Drag furniture to position in 3D view',
          'Click objects to select and modify properties'
        ]
      }
    ])

    const closeTutorial = () => {
      showTutorial.value = false
      if (dontShowAgain.value) {
        localStorage.setItem('hideTutorial', 'true')
      }
      emit('close')
    }

    const loadSample = () => {
      emit('load-sample')
      closeTutorial()
    }

    const show = () => {
      const hidePreference = localStorage.getItem('hideTutorial')
      if (!hidePreference) {
        showTutorial.value = true
      }
    }

    onMounted(() => {
      // Show tutorial after a short delay
      setTimeout(() => {
        show()
      }, 2000)
    })

    return {
      showTutorial,
      dontShowAgain,
      tutorialSteps,
      closeTutorial,
      loadSample,
      show
    }
  }
}
</script>

<style scoped>
.tutorial-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
  padding: 2rem;
}

.tutorial-modal {
  background: white;
  border-radius: 16px;
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3);
  max-width: 800px;
  width: 100%;
  max-height: 90vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.tutorial-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.5rem 2rem;
  border-bottom: 1px solid #e9ecef;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
}

.tutorial-header h3 {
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

.tutorial-content {
  padding: 2rem;
  overflow-y: auto;
  flex: 1;
}

.tutorial-step {
  display: flex;
  gap: 1.5rem;
  margin-bottom: 2rem;
  align-items: flex-start;
}

.tutorial-step:last-child {
  margin-bottom: 0;
}

.step-number {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 1.1rem;
  flex-shrink: 0;
}

.step-content {
  flex: 1;
}

.step-content h4 {
  margin: 0 0 0.5rem 0;
  color: #333;
  font-size: 1.2rem;
  font-weight: 600;
}

.step-content p {
  margin: 0 0 1rem 0;
  color: #666;
  line-height: 1.6;
}

.step-tips {
  background: #f8f9fa;
  padding: 1rem;
  border-radius: 8px;
  border-left: 4px solid #667eea;
}

.step-tips strong {
  color: #333;
  display: block;
  margin-bottom: 0.5rem;
}

.step-tips ul {
  margin: 0;
  padding-left: 1.5rem;
}

.step-tips li {
  margin-bottom: 0.25rem;
  color: #555;
}

.tutorial-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.5rem 2rem;
  border-top: 1px solid #e9ecef;
  background: #f8f9fa;
}

.dont-show-again {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9rem;
  color: #666;
  cursor: pointer;
}

.dont-show-again input {
  margin: 0;
}

.tutorial-actions .btn {
  padding: 0.75rem 1.5rem;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-weight: 500;
  font-size: 1rem;
  transition: all 0.2s ease;
  margin-left: 1rem;
}

.btn-primary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
}

.btn-primary:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
}

.btn-secondary {
  background: #6c757d;
  color: white;
}

.btn-secondary:hover {
  background: #545b62;
}

@media (max-width: 768px) {
  .tutorial-overlay {
    padding: 1rem;
  }
  
  .tutorial-step {
    flex-direction: column;
    text-align: center;
  }
  
  .tutorial-actions {
    flex-direction: column;
    gap: 1rem;
    align-items: stretch;
  }
  
  .tutorial-actions .btn {
    margin-left: 0;
  }
}
</style>
