<script setup lang="ts">
/** Options for the active tool, shown above the plan. */
import { computed } from 'vue'
import { DEFAULTS } from '@/core/model/defaults'
import type { WallKind } from '@/core/model/types'
import FormRow from '@/ui/FormRow.vue'
import LengthInput from '@/ui/LengthInput.vue'
import SegmentedControl from '@/ui/SegmentedControl.vue'
import SelectInput from '@/ui/SelectInput.vue'
import { getOpeningStyle, sizeForStyle, stylesFor } from '@/core/openings/styles'
import { AREA_PRESETS } from '@/core/operations/areas'
import { comfortableLengths, L_STAIR_DEFAULTS, STAIR_DEFAULTS } from '@/core/operations/stairs'
import type { StairShape } from '@/core/model/types'
import { finishDisplayColor } from '@/core/materials/catalog'
import { usePlanStore } from '@/stores/plan'
import { useEditorStore } from '@/stores/editor'
import { useProjectStore } from '@/stores/project'
import { useFurnitureStore } from '@/stores/furniture'

const editor = useEditorStore()
const project = useProjectStore()
const units = computed(() => project.project.settings.units)

const thicknessPresets = computed(() => [
  { value: String(DEFAULTS.exteriorWallThickness), label: 'Exterior' },
  { value: String(DEFAULTS.interiorWallThickness), label: 'Interior' },
])
const kinds: { value: WallKind; label: string }[] = [
  { value: 'full', label: 'Full' },
  { value: 'half', label: 'Half' },
  { value: 'railing', label: 'Railing' },
]
const openingKind = computed(() =>
  editor.tool === 'door' || editor.tool === 'window' || editor.tool === 'arch' ? editor.tool : null,
)
const plan = usePlanStore()
const hand = useFurnitureStore()

/** Opens the furniture catalog at its garden plants. */
function openGarden() {
  hand.category = 'garden'
  editor.tool = 'furniture'
}
/** Lengths that give about 26 cm steps up to the next floor. */
const suggested = computed(() => comfortableLengths(editor.stairOptions, plan.rise))
const comfortable = computed(
  () =>
    Math.abs(editor.stairOptions.length - suggested.value.length) <= 1 &&
    (editor.stairOptions.shape !== 'l' ||
      Math.abs(editor.stairOptions.length2 - suggested.value.length2) <= 1),
)
const stairShapes: { value: StairShape; label: string; hint: string }[] = [
  { value: 'straight', label: 'Straight', hint: 'One straight flight' },
  { value: 'l', label: 'L-shaped', hint: 'Two flights at a right angle, with a landing' },
]
/** Switching shape starts from that shape's usual sizes. */
function setStairShape(shape: StairShape) {
  const o = editor.stairOptions
  if (o.shape === shape) return
  o.shape = shape
  Object.assign(o, shape === 'l' ? L_STAIR_DEFAULTS : { length: STAIR_DEFAULTS.length })
}
function useComfortable() {
  Object.assign(editor.stairOptions, suggested.value)
}

const styleOptions = computed(() =>
  openingKind.value
    ? stylesFor(openingKind.value).map((s) => ({ value: s.id, label: s.name }))
    : [],
)

/** Picks the style for new openings, widening them when the style needs it. */
function setStyle(id: string) {
  const kind = openingKind.value
  if (!kind) return
  const options = editor.openingOptions[kind]
  const previous = getOpeningStyle(options.catalogId, kind)
  const style = getOpeningStyle(id, kind)
  options.catalogId = style.id
  const size = sizeForStyle(style, options, Infinity, previous)
  options.width = size.width
  options.height = size.height
  if (kind === 'window') options.sillHeight = size.sillHeight
}
</script>

<template>
  <div v-if="editor.tool === 'wall' || editor.tool === 'room'" class="options">
    <SegmentedControl
      :value="String(editor.wallOptions.thickness)"
      :options="thicknessPresets"
      @change="(v) => (editor.wallOptions.thickness = Number(v))"
    />
    <FormRow label="Thickness">
      <LengthInput
        :value="editor.wallOptions.thickness"
        :units="units"
        :min="2"
        :max="100"
        @commit="(v) => (editor.wallOptions.thickness = v)"
      />
    </FormRow>
    <SegmentedControl
      :value="editor.wallOptions.kind"
      :options="kinds"
      @change="(v) => (editor.wallOptions.kind = v)"
    />
  </div>
  <div v-else-if="editor.tool === 'stairs'" class="options">
    <SegmentedControl
      :value="editor.stairOptions.shape"
      :options="stairShapes"
      @change="setStairShape"
    />
    <SegmentedControl
      v-if="editor.stairOptions.shape === 'l'"
      :value="editor.stairOptions.turn"
      :options="[
        { value: 'left', label: 'Turn left', hint: 'Turns left at the landing (T)' },
        { value: 'right', label: 'Turn right', hint: 'Turns right at the landing (T)' },
      ]"
      @change="(v) => (editor.stairOptions.turn = v)"
    />
    <FormRow label="Width">
      <LengthInput
        :value="editor.stairOptions.width"
        :units="units"
        :min="50"
        :max="400"
        @commit="(v) => (editor.stairOptions.width = v)"
      />
    </FormRow>
    <FormRow :label="editor.stairOptions.shape === 'l' ? 'First run' : 'Length'">
      <LengthInput
        :value="editor.stairOptions.length"
        :units="units"
        :min="60"
        :max="1500"
        @commit="(v) => (editor.stairOptions.length = v)"
      />
    </FormRow>
    <FormRow v-if="editor.stairOptions.shape === 'l'" label="Second run">
      <LengthInput
        :value="editor.stairOptions.length2"
        :units="units"
        :min="25"
        :max="1500"
        @commit="(v) => (editor.stairOptions.length2 = v)"
      />
    </FormRow>
    <button v-if="!comfortable" type="button" class="link" @click="useComfortable">
      Comfortable length
    </button>
  </div>
  <div v-else-if="editor.tool === 'area'" class="options presets">
    <button
      v-for="p in AREA_PRESETS"
      :key="p.id"
      type="button"
      class="preset"
      :aria-pressed="editor.areaPreset === p.id"
      @click="editor.areaPreset = p.id"
    >
      <span class="dot" :style="{ background: finishDisplayColor(p.finish) }" />
      {{ p.name }}
    </button>
    <button type="button" class="link" @click="openGarden">Plants &amp; trees…</button>
  </div>
  <div v-else-if="openingKind" class="options">
    <FormRow v-if="styleOptions.length > 1" label="Style">
      <SelectInput
        label="Style"
        :value="editor.openingOptions[openingKind].catalogId"
        :options="styleOptions"
        @change="setStyle"
      />
    </FormRow>
    <FormRow label="Width">
      <LengthInput
        :value="editor.openingOptions[openingKind].width"
        :units="units"
        :min="30"
        :max="1000"
        @commit="(v) => (editor.openingOptions[openingKind!].width = v)"
      />
    </FormRow>
    <FormRow label="Height">
      <LengthInput
        :value="editor.openingOptions[openingKind].height"
        :units="units"
        :min="20"
        :max="1000"
        @commit="(v) => (editor.openingOptions[openingKind!].height = v)"
      />
    </FormRow>
    <FormRow v-if="openingKind === 'window'" label="Sill height">
      <LengthInput
        :value="editor.openingOptions.window.sillHeight"
        :units="units"
        @commit="(v) => (editor.openingOptions.window.sillHeight = v)"
      />
    </FormRow>
  </div>
</template>

<style scoped>
.link {
  border: 0;
  background: none;
  color: var(--accent);
  font: inherit;
  cursor: pointer;
}
.presets {
  gap: 4px;
}
.preset {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  cursor: pointer;
}
.preset[aria-pressed='true'] {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 15%);
}
.options {
  /* Centered, but never wider than the pane: on a narrow pane the fields wrap instead of
     spilling over the tool rail. */
  position: absolute;
  top: 12px;
  left: 12px;
  right: 12px;
  width: fit-content;
  max-width: calc(100% - 24px);
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  padding: 6px 12px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
  z-index: 5;
}
.options :deep(.form-row) {
  grid-template-columns: auto 110px;
}
</style>
