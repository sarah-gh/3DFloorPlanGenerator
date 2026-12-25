/**
 * Calibrate tool: click two points on the background picture whose real distance you know,
 * then type that distance. The picture is rescaled to match. Ends in the Select tool.
 */
import { computed, ref } from 'vue'
import { distance } from '@/core/geometry/vec2'
import type { Vec2 } from '@/core/model/types'
import { calibrateBackground } from '@/core/operations/background'
import { parseLength } from '@/core/units/length'
import { showToast } from '@/ui/toast'
import type { ToolContext } from './context'
import { emptyOverlay, type Overlay, type PlanTool } from './types'

const LENGTH_KEYS = /^[0-9.,'"\-a-zA-Z ]$/

export function createCalibrateTool(ctx: ToolContext): PlanTool {
  const start = ref<Vec2 | null>(null)
  const end = ref<Vec2 | null>(null)
  /** True once both points are set and we wait for the length. */
  const placed = ref(false)
  const typed = ref('')
  const units = () => ctx.project.project.settings.units

  const reset = () => {
    start.value = null
    end.value = null
    placed.value = false
    typed.value = ''
  }

  const overlay = computed<Overlay>(() => {
    const o = emptyOverlay()
    if (!start.value || !end.value) return o
    o.lines.push({ from: start.value, to: end.value, style: 'measure' })
    o.labels.push({
      at: { x: (start.value.x + end.value.x) / 2, y: (start.value.y + end.value.y) / 2 },
      text: placed.value
        ? `Real length: ${typed.value}▏`
        : ctx.length(distance(start.value, end.value)),
      style: placed.value ? 'input' : 'default',
    })
    return o
  })

  function apply() {
    const length = parseLength(typed.value, units())
    if (length === null || !(length > 0)) {
      showToast('Type a length, like 4m or 400', 'error')
      return
    }
    const a = start.value!
    const b = end.value!
    ctx.project.change('Calibrate background', (d) => void calibrateBackground(d, a, b, length))
    showToast('Background scaled. Trace over it with the Wall or Room tool.')
    reset()
    ctx.editor.tool = 'select'
  }

  return {
    cursor: 'crosshair',
    overlay,
    hint: computed(() => {
      if (!ctx.project.project.background) return 'Add a background picture first'
      if (placed.value) return 'Type the real length of this line, then press Enter · Esc cancels'
      if (start.value) return 'Click the other end of a line whose real length you know'
      return 'Click one end of a line on the picture whose real length you know'
    }),
    onPointerMove(e) {
      // No snapping to walls: the points are on the picture, not on the plan.
      if (start.value && !placed.value) end.value = e.point
    },
    onPointerDown(e) {
      if (e.button !== 0 || !ctx.project.project.background) return
      if (placed.value) return
      if (!start.value) {
        start.value = e.point
        end.value = e.point
        return
      }
      if (distance(start.value, e.point) < ctx.viewport.px(4)) return
      end.value = e.point
      placed.value = true
    },
    onPointerUp() {},
    onKeyDown(e) {
      if (e.key === 'Escape') {
        if (!start.value) {
          ctx.editor.tool = 'select'
          return true
        }
        reset()
        return true
      }
      if (!placed.value) return false
      if (e.key === 'Enter') {
        apply()
        return true
      }
      if (e.key === 'Backspace') {
        typed.value = typed.value.slice(0, -1)
        return true
      }
      if (e.key.length === 1 && LENGTH_KEYS.test(e.key) && !e.ctrlKey && !e.metaKey) {
        typed.value += e.key
        return true
      }
      return false
    },
    cancel: reset,
  }
}
