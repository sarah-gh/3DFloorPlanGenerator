<script setup lang="ts">
/** Shown when nothing is selected: project and level settings. */
import { computed } from 'vue'
import type { RoofKind, UnitSystem } from '@/core/model/types'
import { getAutoRoof, setAutoRoofKind, updateRoof } from '@/core/operations/roofs'
import { removeBackground, setBackground, updateBackground } from '@/core/operations/background'
import { pickBackgroundPicture } from '@/features/project/backgroundPicture'
import { useEditorStore } from '@/stores/editor'
import { showToast } from '@/ui/toast'
import AppButton from '@/ui/AppButton.vue'
import NumberInput from '@/ui/NumberInput.vue'
import ColorInput from '@/ui/ColorInput.vue'
import FormRow from '@/ui/FormRow.vue'
import LengthInput from '@/ui/LengthInput.vue'
import SegmentedControl from '@/ui/SegmentedControl.vue'
import TextInput from '@/ui/TextInput.vue'
import InspectorSection from './InspectorSection.vue'
import { useInspector } from './useInspector'

const { project, plan, units, changeLevel } = useInspector()
const settings = computed(() => project.project.settings)

const roof = computed(() => getAutoRoof(plan.level))
const roofKinds: { value: RoofKind | 'none'; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'flat', label: 'Flat' },
  { value: 'gable', label: 'Gable' },
  { value: 'hip', label: 'Hip' },
  { value: 'shed', label: 'Shed' },
]
const setRoofKind = (kind: RoofKind | 'none') =>
  changeLevel('Change roof', (lv) => setAutoRoofKind(lv, kind === 'none' ? null : kind))
const patchRoof = (label: string, p: Parameters<typeof updateRoof>[2]) =>
  roof.value && changeLevel(label, (lv) => updateRoof(lv, roof.value!.id, p))

const editor = useEditorStore()
const background = computed(() => project.project.background)

/** Middle of what is drawn on this level, or the origin on an empty level. */
function planCenter() {
  const points = Object.values(plan.level.nodes).map((n) => n.position)
  if (points.length === 0) return { x: 0, y: 0 }
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
}

async function addBackground() {
  try {
    const picture = await pickBackgroundPicture()
    if (!picture) return
    project.change('Add background picture', (d) => setBackground(d, picture, planCenter()))
    editor.fitRequest++
    showToast('Now click Calibrate and mark a length you know on the picture.')
  } catch (error) {
    showToast(error instanceof Error ? error.message : 'The picture could not be added.', 'error')
  }
}

function startCalibration() {
  if (editor.layout === '3d') editor.layout = 'split'
  editor.tool = 'calibrate'
}

const unitOptions: { value: UnitSystem; label: string }[] = [
  { value: 'metric', label: 'Metric' },
  { value: 'imperial', label: 'Imperial' },
]
</script>

<template>
  <InspectorSection title="Project">
    <FormRow label="Name">
      <TextInput
        :value="project.project.name"
        @commit="
          (v) =>
            project.change('Rename project', (d) => void (d.name = v.trim() || 'Untitled House'))
        "
      />
    </FormRow>
    <FormRow label="Units">
      <SegmentedControl
        :value="settings.units"
        :options="unitOptions"
        @change="(v) => project.change('Change units', (d) => void (d.settings.units = v))"
      />
    </FormRow>
  </InspectorSection>
  <InspectorSection :title="plan.level.name">
    <FormRow label="Wall height" hint="Height of new walls on this level">
      <LengthInput
        :value="plan.level.wallHeight"
        :units="units"
        :min="50"
        :max="2000"
        @commit="(v) => changeLevel('Change wall height', (lv) => void (lv.wallHeight = v))"
      />
    </FormRow>
  </InspectorSection>
  <InspectorSection title="Roof">
    <SegmentedControl :value="roof?.kind ?? 'none'" :options="roofKinds" @change="setRoofKind" />
    <template v-if="roof">
      <FormRow v-if="roof.kind !== 'flat'" label="Pitch">
        <NumberInput
          :value="roof.pitch"
          suffix="°"
          :min="5"
          :max="60"
          @commit="(v) => patchRoof('Change roof pitch', { pitch: v })"
        />
      </FormRow>
      <FormRow label="Overhang">
        <LengthInput
          :value="roof.overhang"
          :units="units"
          :max="200"
          @commit="(v) => patchRoof('Change roof overhang', { overhang: v })"
        />
      </FormRow>
      <FormRow v-if="roof.kind !== 'flat'" label="Direction" hint="Turn the ridge by 90°">
        <SegmentedControl
          :value="String(roof.direction % 180 === 0 ? 0 : 90)"
          :options="[
            { value: '0', label: 'Along x' },
            { value: '90', label: 'Along y' },
          ]"
          @change="(v) => patchRoof('Turn roof', { direction: Number(v) })"
        />
      </FormRow>
      <FormRow label="Color">
        <ColorInput
          :value="roof.finish.color"
          label="Roof color"
          @commit="(c) => patchRoof('Change roof color', { finish: { ...roof!.finish, color: c } })"
        />
      </FormRow>
    </template>
  </InspectorSection>
  <InspectorSection title="Default wall colors">
    <FormRow label="Inside">
      <ColorInput
        :value="settings.interiorFinish.color"
        label="Inside wall color"
        @commit="
          (c) =>
            project.change(
              'Change inside wall color',
              (d) => void (d.settings.interiorFinish.color = c),
            )
        "
      />
    </FormRow>
    <FormRow label="Outside">
      <ColorInput
        :value="settings.exteriorFinish.color"
        label="Outside wall color"
        @commit="
          (c) =>
            project.change(
              'Change outside wall color',
              (d) => void (d.settings.exteriorFinish.color = c),
            )
        "
      />
    </FormRow>
  </InspectorSection>
  <InspectorSection title="Background picture">
    <p v-if="!background" class="note">
      Trace over a scan or photo of a floor plan. Add it, then calibrate it with one length you
      know.
    </p>
    <div class="buttons">
      <AppButton
        icon="image"
        :label="background ? 'Replace…' : 'Add picture…'"
        @click="addBackground"
      />
      <template v-if="background">
        <AppButton
          icon="ruler"
          label="Calibrate"
          :pressed="editor.tool === 'calibrate'"
          @click="startCalibration"
        />
        <AppButton
          icon="trash"
          label="Remove"
          variant="danger"
          @click="project.change('Remove background picture', removeBackground)"
        />
      </template>
    </div>
    <FormRow v-if="background" label="Opacity">
      <NumberInput
        :value="Math.round(background.opacity * 100)"
        suffix="%"
        :min="5"
        :max="100"
        @commit="
          (v) =>
            project.change('Change background opacity', (d) =>
              updateBackground(d, { opacity: v / 100 }),
            )
        "
      />
    </FormRow>
  </InspectorSection>
  <p class="tip">Select a wall, door, window, room or corner to edit it.</p>
</template>

<style scoped>
.note {
  margin: 0 0 10px;
  color: var(--text-muted);
  line-height: 1.5;
}
.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}
.tip {
  margin: 0;
  padding: 14px 16px;
  color: var(--text-faint);
  line-height: 1.5;
}
</style>
