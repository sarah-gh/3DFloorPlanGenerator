<script setup lang="ts">
/**
 * The 3D toolbar's sun button: a slider for the time of day, a few set times, and a switch
 * for all lamps.
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { daylight, formatHour } from '@/core/lighting/daylight'
import { isLamp, switchLamps } from '@/core/operations/furniture'
import { useEditorStore } from '@/stores/editor'
import { useProjectStore } from '@/stores/project'
import IconButton from '@/ui/IconButton.vue'

const editor = useEditorStore()
const project = useProjectStore()
const open = ref(false)
const root = ref<HTMLElement | null>(null)

const PRESETS = [
  { label: 'Morning', hour: 8 },
  { label: 'Noon', hour: 13 },
  { label: 'Sunset', hour: 18.2 },
  { label: 'Night', hour: 22 },
]

const isNight = computed(() => daylight(editor.timeOfDay).night > 0.5)
const lamps = computed(() =>
  Object.values(project.project.levels).flatMap((lv) => Object.values(lv.furniture).filter(isLamp)),
)
const lampsOn = computed(() => lamps.value.filter((l) => l.lightOn !== false).length)

function setLamps(on: boolean) {
  project.change(on ? 'Turn lamps on' : 'Turn lamps off', (draft) => {
    switchLamps(Object.values(draft.levels), on)
  })
}

function onDocumentPointer(e: PointerEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false
}
document.addEventListener('pointerdown', onDocumentPointer, true)
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocumentPointer, true))
</script>

<template>
  <div ref="root" class="time">
    <IconButton
      :icon="isNight ? 'moon' : 'sun'"
      :label="`Time of day: ${formatHour(editor.timeOfDay)}`"
      hint="Day and night, and the lamps"
      :active="open"
      @click="open = !open"
    />
    <div v-if="open" class="popover" role="dialog" aria-label="Time of day">
      <div class="head">
        <strong>Time of day</strong>
        <span class="clock">{{ formatHour(editor.timeOfDay) }}</span>
      </div>
      <input
        class="slider"
        type="range"
        min="0"
        max="24"
        step="0.25"
        aria-label="Time of day"
        :value="editor.timeOfDay"
        @input="editor.timeOfDay = Number(($event.target as HTMLInputElement).value)"
      />
      <div class="scale">
        <span>0:00</span><span>6:00</span><span>12:00</span><span>18:00</span><span>24:00</span>
      </div>
      <div class="presets">
        <button
          v-for="p in PRESETS"
          :key="p.label"
          type="button"
          :aria-pressed="Math.abs(editor.timeOfDay - p.hour) < 0.01"
          @click="editor.timeOfDay = p.hour"
        >
          {{ p.label }}
        </button>
      </div>
      <div class="lamps">
        <span v-if="lamps.length">Lamps: {{ lampsOn }} of {{ lamps.length }} on</span>
        <span v-else class="muted">No lamps yet: add some from Furniture › Lighting.</span>
        <template v-if="lamps.length">
          <button type="button" :disabled="lampsOn === lamps.length" @click="setLamps(true)">
            All on
          </button>
          <button type="button" :disabled="lampsOn === 0" @click="setLamps(false)">All off</button>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.time {
  position: relative;
}
.popover {
  position: absolute;
  top: calc(100% + 10px);
  right: -8px;
  width: 270px;
  padding: 12px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
  white-space: normal;
  z-index: 10;
}
.head {
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
}
.clock {
  font-variant-numeric: tabular-nums;
}
.slider {
  width: 100%;
  accent-color: var(--accent);
  background: none;
}
.scale {
  display: flex;
  justify-content: space-between;
  color: var(--text-faint);
  font-size: 11px;
}
.presets,
.lamps {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
}
.lamps {
  padding-top: 10px;
  border-top: 1px solid var(--border);
}
.lamps span {
  flex: 1 0 100%;
}
.muted {
  color: var(--text-muted);
}
button {
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  cursor: pointer;
}
button[aria-pressed='true'] {
  border-color: var(--accent);
  background: var(--accent-soft);
}
button:disabled {
  color: var(--text-faint);
  cursor: default;
}
</style>
