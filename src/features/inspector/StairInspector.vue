<script setup lang="ts">
import { computed } from 'vue'
import { levelAbove } from '@/core/operations/levels'
import {
  comfortableLengths,
  L_STAIR_DEFAULTS,
  STAIR_DEFAULTS,
  stairSteps,
  treadDepth,
  updateStair,
  type StairPatch,
} from '@/core/operations/stairs'
import type { Id, StairShape } from '@/core/model/types'
import { formatLength } from '@/core/units/length'
import FinishPicker from '@/features/materials/FinishPicker.vue'
import { useFurnitureStore } from '@/stores/furniture'
import FormRow from '@/ui/FormRow.vue'
import IconButton from '@/ui/IconButton.vue'
import LengthInput from '@/ui/LengthInput.vue'
import NumberInput from '@/ui/NumberInput.vue'
import SegmentedControl from '@/ui/SegmentedControl.vue'
import DeleteButton from './DeleteButton.vue'
import InspectorSection from './InspectorSection.vue'
import { useInspector } from './useInspector'

const props = defineProps<{ stairId: Id }>()
const { project, editor, plan, units, changeLevel, deleteSelection } = useInspector()
const hand = useFurnitureStore()

const stair = computed(() => plan.level.stairs[props.stairId]!)
const steps = computed(() => stairSteps(plan.rise))
/** Depth of each step. Under about 24 cm a flight gets steep. */
const tread = computed(() => treadDepth(stair.value, plan.rise))
const isL = computed(() => stair.value.shape === 'l')
const suggested = computed(() => comfortableLengths(stair.value, plan.rise))
const shapes: { value: StairShape; label: string; hint: string }[] = [
  { value: 'straight', label: 'Straight', hint: 'One straight flight' },
  { value: 'l', label: 'L-shaped', hint: 'Two flights at a right angle, with a landing' },
]

function setShape(shape: StairShape) {
  if ((stair.value.shape ?? 'straight') === shape) return
  patch(
    'Change stair shape',
    shape === 'l'
      ? { shape: 'l', turn: stair.value.turn ?? 'right', ...L_STAIR_DEFAULTS }
      : { shape: 'straight', length: STAIR_DEFAULTS.length },
  )
}
const leadsUp = computed(() => !!levelAbove(project.project, editor.activeLevelId))

const patch = (label: string, p: StairPatch) =>
  changeLevel(label, (lv) => updateStair(lv, props.stairId, p))
</script>

<template>
  <InspectorSection title="Stairs">
    <FormRow label="Shape">
      <SegmentedControl :value="stair.shape ?? 'straight'" :options="shapes" @change="setShape" />
    </FormRow>
    <FormRow v-if="isL" label="Turn">
      <SegmentedControl
        :value="stair.turn ?? 'right'"
        :options="[
          { value: 'left', label: 'Left' },
          { value: 'right', label: 'Right' },
        ]"
        @change="(v) => patch('Change stair turn', { turn: v })"
      />
    </FormRow>
    <FormRow label="Width">
      <LengthInput
        :value="stair.width"
        :units="units"
        :min="50"
        :max="400"
        @commit="(v) => patch('Change stair width', { width: v })"
      />
    </FormRow>
    <FormRow
      :label="isL ? 'First run' : 'Length'"
      :hint="isL ? 'Up to the far side of the landing' : 'Along the climb'"
    >
      <LengthInput
        :value="stair.length"
        :units="units"
        :min="60"
        :max="1500"
        @commit="(v) => patch('Change stair length', { length: v })"
      />
    </FormRow>
    <FormRow v-if="isL" label="Second run" hint="From the landing to the top">
      <LengthInput
        :value="stair.length2 ?? STAIR_DEFAULTS.length2"
        :units="units"
        :min="25"
        :max="1500"
        @commit="(v) => patch('Change stair length', { length2: v })"
      />
    </FormRow>
    <FormRow label="Steps">
      <span>
        {{ steps.count }} × {{ formatLength(steps.riser, units) }} high,
        {{ formatLength(tread, units) }} deep{{ isL ? ', with a landing' : '' }}
      </span>
    </FormRow>
    <p v-if="tread < 24" class="warn">
      These steps are steep: make the {{ isL ? 'runs' : 'flight' }} longer.
      <button type="button" class="link" @click="patch('Change stair length', suggested)">
        Use a comfortable length
      </button>
    </p>
    <p v-if="!leadsUp" class="warn">
      There is no floor above yet. Add one with the floor switcher.
    </p>
    <FormRow label="Rotation">
      <NumberInput
        :value="stair.rotation"
        suffix="°"
        :min="-360"
        :max="720"
        :digits="0"
        @commit="(v) => patch('Rotate stairs', { rotation: v })"
      />
      <IconButton icon="rotate" label="Turn a quarter" @click="hand.rotateSelected(90)" />
    </FormRow>
    <FormRow label="Railing">
      <input
        type="checkbox"
        :checked="stair.railing"
        aria-label="Railing"
        @change="patch('Change stair railing', { railing: !stair.railing })"
      />
    </FormRow>
  </InspectorSection>
  <InspectorSection title="Steps finish">
    <FinishPicker
      :finish="stair.finish"
      surface="floor"
      label="Steps finish"
      @change="(f) => patch('Paint stairs', { finish: { ...f } })"
    />
  </InspectorSection>
  <InspectorSection title="Actions">
    <DeleteButton label="Delete stairs" @click="deleteSelection" />
  </InspectorSection>
</template>

<style scoped>
.link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent);
  font: inherit;
  cursor: pointer;
}
.warn {
  margin: 0;
  color: var(--measure);
  font-size: 12px;
}
</style>
