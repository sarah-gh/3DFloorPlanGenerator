<script setup lang="ts">
/** Options for the active tool, shown above the plan. */
import { computed } from 'vue'
import { DEFAULTS } from '@/core/model/defaults'
import type { WallKind } from '@/core/model/types'
import FormRow from '@/ui/FormRow.vue'
import LengthInput from '@/ui/LengthInput.vue'
import SegmentedControl from '@/ui/SegmentedControl.vue'
import SelectInput from '@/ui/SelectInput.vue'
import { getOpeningStyle, stylesFor } from '@/core/openings/styles'
import { useEditorStore } from '@/stores/editor'
import { useProjectStore } from '@/stores/project'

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
  const style = getOpeningStyle(id, kind)
  options.catalogId = style.id
  if (options.width < style.minWidth) options.width = style.defaultWidth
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
.options {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 16px;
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
