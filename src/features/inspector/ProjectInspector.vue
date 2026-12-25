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
import { applyStyle, HOUSE_STYLES, type HouseStyle } from '@/core/materials/styles'
import FinishPicker from '@/features/materials/FinishPicker.vue'
import MaterialSwatch from '@/features/materials/MaterialSwatch.vue'
import { confirmDialog } from '@/ui/dialog'
import NumberInput from '@/ui/NumberInput.vue'
import FormRow from '@/ui/FormRow.vue'
import LengthInput from '@/ui/LengthInput.vue'
import SegmentedControl from '@/ui/SegmentedControl.vue'
import TextInput from '@/ui/TextInput.vue'
import InspectorSection from './InspectorSection.vue'
import DeleteButton from './DeleteButton.vue'
import { removeLevel, setLevelWallHeight } from '@/core/operations/levels'
import { formatLength } from '@/core/units/length'
import { useInspector } from './useInspector'

const { project, plan, units } = useInspector()
const settings = computed(() => project.project.settings)

const editor = useEditorStore()

/** The roof always sits on the top level, whichever level is being edited. */
const roofLevel = computed(() => project.project.levels[project.project.levelOrder.at(-1)!]!)
const roofIsElsewhere = computed(() => roofLevel.value.id !== editor.activeLevelId)
const roof = computed(() => getAutoRoof(roofLevel.value))
const changeRoofLevel = (label: string, recipe: Parameters<typeof project.changeLevel>[2]) =>
  project.changeLevel(label, roofLevel.value.id, recipe)
const roofKinds: { value: RoofKind | 'none'; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'flat', label: 'Flat' },
  { value: 'gable', label: 'Gable' },
  { value: 'hip', label: 'Hip' },
  { value: 'shed', label: 'Shed' },
]
function setRoofKind(kind: RoofKind | 'none') {
  changeRoofLevel('Change roof', (lv) => setAutoRoofKind(lv, kind === 'none' ? null : kind))
  // Cutaway and Walls down hide the roof: show it, so the change can be seen.
  if (kind !== 'none') {
    editor.wallDisplay = 'up'
    editor.showRoof = true
  }
}
const patchRoof = (label: string, p: Parameters<typeof updateRoof>[2]) =>
  roof.value && changeRoofLevel(label, (lv) => updateRoof(lv, roof.value!.id, p))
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

async function useStyle(style: HouseStyle) {
  const painted = project.levels.some((lv) =>
    Object.values(lv.walls).some((w) => w.left || w.right),
  )
  if (painted) {
    const ok = await confirmDialog({
      title: `Use the ${style.name} style?`,
      message: 'Walls you painted one by one go back to the style. You can undo this.',
      confirmLabel: 'Use style',
    })
    if (!ok) return
  }
  project.change(`Style: ${style.name}`, (d) => applyStyle(d, style))
}

function renameLevel(v: string) {
  const id = editor.activeLevelId
  const name = v.trim()
  if (name) project.change('Rename floor', (d) => void (d.levels[id]!.name = name))
}

async function deleteLevel() {
  const id = editor.activeLevelId
  const level = plan.level
  const empty = Object.keys(level.walls).length + Object.keys(level.furniture).length === 0
  if (
    !empty &&
    !(await confirmDialog({
      title: `Delete ${level.name}?`,
      message: 'Its walls, rooms, furniture and stairs are removed too. You can undo this.',
      confirmLabel: 'Delete floor',
      danger: true,
    }))
  )
    return
  project.change('Delete floor', (d) => void removeLevel(d, id))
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
    <FormRow label="Name">
      <TextInput :value="plan.level.name" @commit="renameLevel" />
    </FormRow>
    <FormRow label="Wall height" hint="Floor to floor. Walls and the floors above follow.">
      <LengthInput
        :value="plan.level.wallHeight"
        :units="units"
        :min="50"
        :max="2000"
        @commit="
          (v) =>
            project.change('Change wall height', (d) =>
              setLevelWallHeight(d, editor.activeLevelId, v),
            )
        "
      />
    </FormRow>
    <FormRow
      v-if="project.project.levelOrder.length > 1"
      label="Floor level"
      hint="Height of this floor above the ground. Set by the walls below."
    >
      <span>{{
        plan.level.elevation === 0 ? 'Ground' : formatLength(plan.level.elevation, units)
      }}</span>
    </FormRow>
    <DeleteButton
      v-if="project.project.levelOrder.length > 1"
      :label="`Delete ${plan.level.name.toLowerCase()}`"
      @click="deleteLevel"
    />
  </InspectorSection>
  <InspectorSection title="Roof">
    <p v-if="roofIsElsewhere" class="note">
      The roof sits on top of the house, on {{ roofLevel.name }}.
    </p>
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
      <FormRow
        v-if="roof.kind !== 'flat'"
        label="Direction"
        :hint="
          roof.kind === 'shed'
            ? 'Which way the roof rises'
            : 'Turn the ridge by 90°. On L-, T- and U-shaped houses each wing\'s ridge runs along the wing.'
        "
      >
        <SegmentedControl
          :value="String(roof.direction % 180 === 0 ? 0 : 90)"
          :options="[
            { value: '0', label: 'Along x' },
            { value: '90', label: 'Along y' },
          ]"
          @change="(v) => patchRoof('Turn roof', { direction: Number(v) })"
        />
      </FormRow>
      <div class="sub">Roofing</div>
      <FinishPicker
        :finish="roof.finish"
        surface="roof"
        label="Roofing"
        @change="(f) => patchRoof('Change roofing', { finish: f })"
      />
    </template>
  </InspectorSection>
  <InspectorSection title="House style">
    <p class="note">Sets every wall, floor, ceiling and the roof at once. You can undo it.</p>
    <div class="styles">
      <button
        v-for="style in HOUSE_STYLES"
        :key="style.id"
        type="button"
        class="style"
        @click="useStyle(style)"
      >
        <span class="chips">
          <MaterialSwatch :finish="style.exterior" :size="18" />
          <MaterialSwatch :finish="style.roof" :size="18" />
          <MaterialSwatch :finish="style.floor" :size="18" />
        </span>
        {{ style.name }}
      </button>
    </div>
  </InspectorSection>
  <InspectorSection title="Default wall finishes">
    <div class="sub">Inside</div>
    <FinishPicker
      :finish="settings.interiorFinish"
      surface="wall"
      label="Inside walls"
      @change="
        (f) => project.change('Change inside walls', (d) => void (d.settings.interiorFinish = f))
      "
    />
    <div class="sub">Outside</div>
    <FinishPicker
      :finish="settings.exteriorFinish"
      surface="wall"
      label="Outside walls"
      @change="
        (f) => project.change('Change outside walls', (d) => void (d.settings.exteriorFinish = f))
      "
    />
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
.sub {
  margin: 10px 0 4px;
  color: var(--text-muted);
  font-size: 12px;
}
.sub:first-child {
  margin-top: 0;
}
.styles {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.style {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
  padding: 7px 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  cursor: pointer;
  text-align: left;
  font-size: 12px;
}
.style:hover {
  border-color: var(--accent);
}
.chips {
  display: flex;
  gap: 3px;
}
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
